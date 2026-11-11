# Spike: phone tilt to dots

Throwaway test of whether phone tilt can control dots on a laptop screen with low delay.

## Run

```
cd spike && npm install && node server.js
```

In another terminal, expose it over HTTPS (phones need a secure context for motion and wake lock):

```
cloudflared tunnel --url http://localhost:3000
```

Open `<tunnel-url>/screen` on the laptop, then scan the QR code with a phone.
