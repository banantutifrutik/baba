import asyncio
import json
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

app = FastAPI(title="SSE Progress Demo")

# CORS — чтобы React с localhost:5173 мог подключаться
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def sse_format(event: str, data: dict) -> str:
    """
    Формирует SSE-сообщение с именованным событием.
    Формат: event: <name>\ndata: <json>\n\n
    """
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def progress_generator(request: Request):
    """
    Генератор SSE-событий.
    Отправляет 5 событий progress (20, 40, 60, 80, 100)
    и одно финальное complete.
    """
    steps = [20, 40, 60, 80, 100]

    try:
        for value in steps:
            # Если клиент отключился — прекращаем генерацию
            if await request.is_disconnected():
                print("[SSE] Клиент отключился, останавливаем генератор")
                return

            payload = {"value": value, "message": f"Обработано {value}%"}
            yield sse_format("progress", payload)
            await asyncio.sleep(1)  # имитация работы

        # Финальное событие
        if not await request.is_disconnected():
            yield sse_format(
                "complete",
                {"value": 100, "message": "Задача завершена успешно!"},
            )

    except asyncio.CancelledError:
        print("[SSE] Генерация отменена")
        raise


@app.get("/progress")
async def progress(request: Request):
    """
    SSE-эндпоинт. Возвращает StreamingResponse с правильными заголовками.
    """
    return StreamingResponse(
        progress_generator(request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # отключаем буферизацию в nginx
        },
    )


@app.get("/health")
def health():
    return {"status": "ok"}