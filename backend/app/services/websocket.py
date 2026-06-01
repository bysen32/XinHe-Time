from fastapi import WebSocket, WebSocketDisconnect
from typing import Set
import json


class ConnectionManager:
    """WebSocket 连接管理器，实现实时同步"""

    def __init__(self):
        self.active_connections: dict[str, set[WebSocket]] = {}

    async def connect(self, user_id: str, websocket: WebSocket):
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)

    def disconnect(self, user_id: str, websocket: WebSocket):
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]

    async def send_to_user(self, user_id: str, data: dict):
        """向用户的所有设备发送实时更新"""
        if user_id in self.active_connections:
            message = json.dumps(data, default=str)
            for ws in self.active_connections[user_id]:
                try:
                    await ws.send_text(message)
                except Exception:
                    pass

    async def broadcast(self, data: dict):
        """向所有在线用户广播（用于管理后台）"""
        message = json.dumps(data, default=str)
        for user_sockets in self.active_connections.values():
            for ws in user_sockets:
                try:
                    await ws.send_text(message)
                except Exception:
                    pass


manager = ConnectionManager()
