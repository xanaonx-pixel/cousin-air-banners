# /cz/ - Cousin Banners

Imageboard-style banner maker for NFTs (Retardio Cousins Classic on Solana, and Milady).
Pick a collection, enter the NFT number, write greentext and replies, press Post, then save the banner (1500×500 for X, 1584×396 for LinkedIn).

## Run

Needs Node.js 18 or newer.

```
HELIUS_KEY=your_key node server.js
```

Windows PowerShell:

```
$env:HELIUS_KEY="your_key"
node server.js
```

Open http://localhost:8080

- No API key needed: Retardio Cousins Classic images come from the collection's public metadata (indexed once into `cache/rcc.json`), Milady from miladymaker.net.
- `RCC_COLLECTION` — optional, Retardio Cousins Classic collection address (found automatically if empty).
- `PORT` — optional, default 8080.

Images are cached in `cache/`, logs go to `logs/server.log`.

## Backgrounds

- Pick "Upload a background…" to use any picture from your device.
- Or put PNG/JPG/WEBP/GIF files in the `backgrounds/` folder; they show under Background > Library when the server runs.
