import "dotenv/config";
import { createApp } from "./app.js";

const PORT = process.env.PORT || 4000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`토닥토닥 백엔드가 http://localhost:${PORT} 에서 실행 중입니다.`);
});
