from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from jose import jwt
from passlib.context import CryptContext
from app.database import get_db
from app.models.user import User
from app.models.user_attributes import UserAttributes
from app.schemas.user import UserCreate, UserLogin, TokenResponse, UserResponse, AdminUpdate
from app.config import settings
from app.services.wechat import get_wechat_qrcode_url, exchange_code_for_openid, get_wechat_userinfo
import qrcode
from io import BytesIO
import base64
import uuid

router = APIRouter(prefix="/api/auth", tags=["auth"])
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def create_access_token(user_id: str) -> str:
    expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": user_id, "exp": expire}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = payload.get("sub")
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=401, detail="用户不存在")
        return user
    except Exception:
        raise HTTPException(status_code=401, detail="无效的token")


# ==================== 账号密码登录 ====================


@router.post("/register", response_model=TokenResponse)
def register(data: UserCreate, db: Session = Depends(get_db)):
    if data.email:
        existing = db.query(User).filter(User.email == data.email).first()
        if existing:
            raise HTTPException(status_code=400, detail="邮箱已注册")

    user = User(
        username=data.username or data.email,
        email=data.email,
        password_hash=pwd_context.hash(data.password) if data.password else None,
        wechat_openid=data.wechat_openid,
        phone=data.phone,
    )
    db.add(user)
    db.flush()  # 先 flush 获取 user.id

    # 自动创建属性记录
    attrs = UserAttributes(user_id=user.id)
    db.add(attrs)
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id))
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.post("/login", response_model=TokenResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user = None

    if data.wechat_openid:
        user = db.query(User).filter(User.wechat_openid == data.wechat_openid).first()
    elif data.email and data.password:
        user = db.query(User).filter(User.email == data.email).first()
        if user and not pwd_context.verify(data.password, user.password_hash):
            raise HTTPException(status_code=401, detail="密码错误")
    elif data.phone:
        user = db.query(User).filter(User.phone == data.phone).first()

    if not user:
        raise HTTPException(status_code=401, detail="登录失败")

    user.last_login = datetime.utcnow()
    db.commit()

    token = create_access_token(str(user.id))
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.get("/me", response_model=UserResponse)
def get_me(user: User = Depends(get_current_user)):
    return UserResponse.model_validate(user)


# ==================== 微信登录 ====================


@router.get("/wechat/url")
def get_wechat_url(request: Request):
    """获取微信扫码登录的二维码 URL"""
    host = request.headers.get("host", "localhost:5173")
    protocol = "https" if "production" in str(host) else "http"
    redirect_uri = f"{protocol}://{host}/api/auth/wechat/callback"

    url = get_wechat_qrcode_url(redirect_uri)
    if not url:
        # 未配置微信凭证，返回测试模式提示
        return {
            "configured": False,
            "message": "微信登录尚未配置，请在 .env 中设置 WECHAT_APP_ID 和 WECHAT_APP_SECRET",
            "test_mode": True,
            "redirect_uri": redirect_uri,
        }

    return {"configured": True, "url": url, "redirect_uri": redirect_uri}


@router.post("/wechat/callback")
def wechat_callback(code: str, db: Session = Depends(get_db)):
    """微信回调处理：交换 code → OpenID → 登录/注册"""
    # 尝试从 code 获取 OpenID
    token_data = exchange_code_for_openid(code)

    if not token_data:
        # 回调失败，尝试用 code 作为直接的 OpenID（测试模式）
        openid = code
        unionid = None
    else:
        openid = token_data["openid"]
        unionid = token_data.get("unionid")

    if not openid:
        raise HTTPException(status_code=400, detail="微信登录失败，无法获取 OpenID")

    # 查找已有用户
    user = db.query(User).filter(User.wechat_openid == openid).first()

    if not user:
        # 尝试用 unionid 查找
        if unionid:
            user = db.query(User).filter(User.wechat_unionid == unionid).first()

    if not user:
        # 新用户，自动注册
        userinfo = None
        if token_data and token_data.get("access_token"):
            userinfo = get_wechat_userinfo(token_data["access_token"], openid)

        nickname = userinfo.get("nickname", f"wx_{openid[:8]}") if userinfo else f"wx_{openid[:8]}"
        avatar = userinfo.get("avatar", "") if userinfo else ""

        user = User(
            username=nickname,
            wechat_openid=openid,
            wechat_unionid=unionid,
            avatar=avatar,
        )
        db.add(user)
        db.flush()

        attrs = UserAttributes(user_id=user.id)
        db.add(attrs)

    user.last_login = datetime.utcnow()
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id))
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


# ==================== 微信扫码登录（带二维码） ====================


@router.get("/wechat/qrcode")
def wechat_qrcode(request: Request):
    """获取微信登录二维码（Base64 PNG）"""
    host = request.headers.get("host", "localhost:8000")
    protocol = "https" if "production" in str(host) else "http"

    if settings.WECHAT_APP_ID:
        # 生产模式：返回真正的微信 OAuth URL
        redirect_uri = f"{protocol}://{host}/api/auth/wechat/callback"
        oauth_url = get_wechat_qrcode_url(redirect_uri)
        if oauth_url:
            # 生成二维码图片
            img = qrcode.make(oauth_url)
            buf = BytesIO()
            img.save(buf, format="PNG")
            qr_b64 = base64.b64encode(buf.getvalue()).decode()
            return {
                "configured": True,
                "qr_base64": qr_b64,
                "url": oauth_url,
                "test_mode": False,
            }

    # 测试模式：生成一个测试二维码
    test_openid = f"test_scan_{uuid.uuid4().hex[:8]}"
    callback_url = f"{protocol}://{host}/wechat-scan.html?code={test_openid}"
    img = qrcode.make(callback_url)
    buf = BytesIO()
    img.save(buf, format="PNG")
    qr_b64 = base64.b64encode(buf.getvalue()).decode()

    return {
        "configured": False,
        "qr_base64": qr_b64,
        "test_openid": test_openid,
        "test_mode": True,
        "message": "测试模式：扫码或用 OpenID 登录",
    }


@router.post("/wechat/scan-callback")
def wechat_scan_callback(code: str, db: Session = Depends(get_db)):
    """扫码回调（测试模式）"""
    if not code or not code.startswith("test_scan_"):
        raise HTTPException(status_code=400, detail="无效的扫码凭证")

    # 查找或创建用户
    user = db.query(User).filter(User.wechat_openid == code).first()
    if not user:
        nickname = f"扫码用户_{code[-8:]}"
        user = User(
            username=nickname,
            wechat_openid=code,
        )
        db.add(user)
        db.flush()
        attrs = UserAttributes(user_id=user.id)
        db.add(attrs)

    user.last_login = datetime.utcnow()
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id))
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


# ==================== 管理员设置 ====================


@router.patch("/set-admin/{user_id}")
def set_admin(
    user_id: str,
    data: AdminUpdate,
    db: Session = Depends(get_db),
):
    """设置/取消管理员权限"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    user.is_admin = data.is_admin
    db.commit()
    return {"message": "管理员权限已更新", "is_admin": user.is_admin}


@router.post("/wechat/bind")
def bind_wechat(
    openid: str,
    phone: str = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """绑定微信账号到当前用户"""
    existing = db.query(User).filter(User.wechat_openid == openid).first()
    if existing and existing.id != user.id:
        raise HTTPException(status_code=400, detail="该微信已绑定到其他账号")

    user.wechat_openid = openid
    if phone:
        user.phone = phone
    db.commit()

    return {"message": "微信绑定成功", "openid": openid}
