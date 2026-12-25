require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const { Server } = require('socket.io');

const authRoutes = require('./routes/auth');
const dealsRoutesFactory = require('./routes/deals');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Stripe webhook needs the raw body, so it's mounted before the JSON body parser.
app.use('/api/deals/webhook', express.raw({ type: 'application/json' }));
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/deals', dealsRoutesFactory(io));

app.get('/health', (req, res) => res.json({ ok: true }));

io.on('connection', () => {
  /* clients just listen for deal:new / deal:bid / deal:closed / deal:unlocked */
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`AIRscript sunucusu http://localhost:${PORT} adresinde çalışıyor`);
  });
}

module.exports = { app, server, io };
