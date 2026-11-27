import { useEffect, useRef, useState } from "react";

const SSE_URL = "http://localhost:8000/progress";

export default function App() {
  const [progress, setProgress] = useState(0);        // 0..100
  const [message, setMessage] = useState("");         // текст от сервера
  const [status, setStatus] = useState("idle");       // idle | running | done | error
  const [error, setError] = useState(null);
  const [log, setLog] = useState([]);                 // журнал событий
  const esRef = useRef(null);                         // ссылка на EventSource

  // Останавливаем соединение вручную
  const stopStream = () => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
  };

  const startStream = () => {
    // Закрываем старое соединение, если было
    stopStream();

    setProgress(0);
    setMessage("");
    setError(null);
    setStatus("running");
    setLog([]);

    // 3. Создаём EventSource
    const es = new EventSource(SSE_URL);
    esRef.current = es;

    // 4. Именованные события: progress
    es.addEventListener("progress", (e) => {
      try {
        const data = JSON.parse(e.data);
        setProgress(data.value ?? 0);
        setMessage(data.message ?? "");
        setLog((prev) => [
          ...prev,
          `progress: ${data.value}% — ${data.message}`,
        ]);
      } catch (err) {
        console.error("Не удалось разобрать progress:", err);
      }
    });

    // 4. Именованные события: complete
    es.addEventListener("complete", (e) => {
      try {
        const data = JSON.parse(e.data);
        setProgress(100);
        setMessage(data.message ?? "Готово");
        setStatus("done");
        setLog((prev) => [...prev, `complete: ${data.message}`]);
      } catch (err) {
        console.error("Не удалось разобрать complete:", err);
      } finally {
        // 6. Корректное закрытие при получении complete
        es.close();
        esRef.current = null;
      }
    });

    // 7. Обработка ошибок
    es.onerror = (err) => {
      console.error("EventSource error:", err);
      // Если соединение уже было закрыто сами — это не ошибка
      if (es.readyState === EventSource.CLOSED) {
        return;
      }
      setStatus("error");
      setError(
        "Соединение с сервером прервано. Убедитесь, что backend запущен " +
          "по адресу http://localhost:8000 и повторите попытку."
      );
      es.close();
      esRef.current = null;
    };

    // Опционально: onmessage — но у нас именованные события, поэтому
    // сюда сообщения без поля event: не приходят
    es.onopen = () => {
      setLog((prev) => [...prev, "соединение открыто"]);
    };
  };

  // 6. Cleanup при размонтировании компонента
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, []);

  // Цвет прогресс-бара в зависимости от статуса
  const barColor =
    status === "done"
      ? "#22c55e"
      : status === "error"
      ? "#ef4444"
      : "#2563eb";

  return (
    <div className="container">
      <h1>Live-прогресс через SSE</h1>

      <div className="card">
        <div className="controls">
          <button
            onClick={startStream}
            disabled={status === "running"}
          >
            {status === "running" ? "Выполняется..." : "Запустить задачу"}
          </button>
          <button
            className="secondary"
            onClick={() => {
              stopStream();
              setStatus("idle");
              setMessage("Остановлено пользователем");
            }}
            disabled={status !== "running"}
          >
            Остановить
          </button>
        </div>

        {/* 5. Визуальный индикатор — прогресс-бар + процент + progress */}
        <div className="progress-wrap">
          <div
            className="progress-bar"
            style={{ width: `${progress}%`, backgroundColor: barColor }}
          />
          <span className="progress-text">{progress}%</span>
        </div>

        <progress value={progress} max={100} className="native-progress" />

        <p className="message">
          {message || "Ожидание запуска..."}
        </p>

        <p className="status">
          Статус: <strong>{status}</strong>
        </p>
      </div>

      {/* 7. Понятное сообщение об ошибке */}
      {error && (
        <div className="card error">
          <strong>Ошибка:</strong> {error}
        </div>
      )}

      {/* Журнал событий */}
      <div className="card log">
        <h3>Журнал событий</h3>
        {log.length === 0 ? (
          <p className="muted">Пока событий нет</p>
        ) : (
          <ul>
            {log.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}