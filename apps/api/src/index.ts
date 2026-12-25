import { app } from "./app";
import { config } from "./config";
import { releaseExpired } from "./services/orders";

app.listen(config.port, "127.0.0.1", () => console.log(`API ready on port ${config.port}`));

setInterval(() => releaseExpired().catch((error) => console.error("Could not release expired orders", error)), 60_000);
