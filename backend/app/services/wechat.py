"""
微信登录服务
- 生成 OAuth2 授权 URL（扫码登录）
- 处理回调，交换 code → access_token → OpenID
- 无凭证时的测试模式（直接绑定）
"""
import logging
from typing import Optional
from httpx import AsyncClient, Client
from app.config import settings

logger = logging.getLogger(__name__)

# 微信公众平台 OAuth2 端点
WECHAT_AUTH_URL = "https://open.weixin.qq.com/connect/qrconnect"
WECHAT_TOKEN_URL = "https://api.weixin.qq.com/sns/oauth2/access_token"
WECHAT_USERINFO_URL = "https://api.weixin.qq.com/sns/userinfo"


def get_wechat_qrcode_url(redirect_uri: str, state: str = "wechat_login") -> str:
    """生成微信扫码登录的二维码 URL"""
    if not settings.WECHAT_APP_ID:
        return None  # 未配置微信凭证

    import urllib.parse
    params = urllib.parse.urlencode({
        "appid": settings.WECHAT_APP_ID,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "snsapi_login",
        "state": state,
    })
    return f"{WECHAT_AUTH_URL}?{params}#wechat_redirect"


def exchange_code_for_openid(code: str) -> Optional[dict]:
    """交换授权码为 access_token 和 OpenID"""
    if not settings.WECHAT_APP_ID or not settings.WECHAT_APP_SECRET:
        return None

    try:
        with Client(timeout=10) as client:
            resp = client.get(WECHAT_TOKEN_URL, params={
                "appid": settings.WECHAT_APP_ID,
                "secret": settings.WECHAT_APP_SECRET,
                "code": code,
                "grant_type": "authorization_code",
            })
            resp.raise_for_status()
            data = resp.json()

            if "openid" not in data:
                logger.error(f"微信登录失败: {data.get('errmsg', '未知错误')}")
                return None

            return {
                "openid": data["openid"],
                "unionid": data.get("unionid"),
                "access_token": data["access_token"],
                "scope": data.get("scope", ""),
            }
    except Exception as e:
        logger.error(f"微信 token 交换失败: {e}")
        return None


def get_wechat_userinfo(access_token: str, openid: str) -> Optional[dict]:
    """获取微信用户信息"""
    try:
        with Client(timeout=10) as client:
            resp = client.get(WECHAT_USERINFO_URL, params={
                "access_token": access_token,
                "openid": openid,
            })
            resp.raise_for_status()
            data = resp.json()

            if "nickname" not in data:
                return None

            return {
                "nickname": data.get("nickname", ""),
                "avatar": data.get("headimgurl", ""),
                "sex": data.get("sex", 0),
                "country": data.get("country", ""),
                "province": data.get("province", ""),
                "city": data.get("city", ""),
            }
    except Exception as e:
        logger.error(f"获取微信用户信息失败: {e}")
        return None
