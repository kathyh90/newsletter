import { createApp } from './app.js';

const { app, config } = await createApp();

app.listen(config.port, () => {
  console.log(`Memories newsletter platform listening on http://localhost:${config.port}`);
});
