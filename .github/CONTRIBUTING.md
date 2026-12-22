# Contributing

## Ask a question or report a bug

[Open an issue](https://github.com/S20N01/neon_pixel_city/issues/new/choose). Beginner questions are welcome, also about a city you are building yourself. If something looks wrong, add a screenshot.

## Change something

Talk to us in an issue first if it is more than a small fix. That way you don't spend a weekend on something we can't use.

1. Fork the repo and clone your fork. You need [Node.js](https://nodejs.org/) 22.12 or newer.
2. Run `npm install` and `npm run dev`, then open the address it prints.
3. Make your change and look at it in the game. The tests can't tell you if something is ugly.
4. Run `npm test` and `npm run build`. GitHub runs both again when you open a pull request.
5. Open the pull request. If your change can be seen, add a picture from before and one from after.

[How it works](../docs/how-it-works.md) shows where everything is in the code.

## Rules we keep

- Everything painted has 16 texels per metre. One unit is one metre.
- The game loads no image, model or sound files. It makes them in code when it starts.
- The files in `src/sim/`, `cityLayout.ts`, `facade.ts` and `facadeLayout.ts` don't import three.js, so the tests can run them without a browser.
- If you change a model, run `npm run models` and commit the new files in `models/`. A test fails if you forget.
- The game has to reach 60 frames per second on a laptop without a separate graphics card. [Speed](../docs/how-it-works.md#speed) explains how we keep it there.

Your change will be under the same [MIT licence](../LICENSE) as the rest.
