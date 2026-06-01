from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.routers import auth, goals, tasks, admin, ai, profile, market, stats, habits
from app.services.websocket import manager

# 创建表
Base.metadata.create_all(bind=engine)

app = FastAPI(title="时间管理APP", version="1.0.0")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 注册路由
app.include_router(auth.router)
app.include_router(goals.router)
app.include_router(tasks.router)
app.include_router(admin.router)
app.include_router(ai.router)
app.include_router(profile.router)
app.include_router(market.router)
app.include_router(stats.router)
app.include_router(habits.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "1.0.0"}


# WebSocket 实时同步
@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    await manager.connect(user_id, websocket)
    try:
        while True:
            data = await websocket.receive_text()
            # 客户端发送的心跳或操作同步
            import json
            msg = json.loads(data)
            msg_type = msg.get("type", "")

            if msg_type == "ping":
                await manager.send_to_user(user_id, {"type": "pong"})
            elif msg_type == "sync":
                # 将用户的操作广播到该用户的其他设备
                await manager.send_to_user(user_id, {
                    "type": "sync",
                    "action": msg.get("action"),
                    "data": msg.get("data"),
                })
    except WebSocketDisconnect:
        manager.disconnect(user_id, websocket)
    except Exception:
        manager.disconnect(user_id, websocket)
