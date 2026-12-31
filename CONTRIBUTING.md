# Contributing

**English** · [Türkçe](CONTRIBUTING.tr.md)

Thanks for looking in. Bug reports, small fixes, translations and new ideas are all welcome, and you do not need to have worked on a game before.

## Before you start

- A small fix can go straight to a pull request.
- For anything bigger (a new spell, a new guardian, a change to how the world looks) open an issue first, so nobody spends a weekend on something that will not fit.
- A security problem does not go into an issue. See [SECURITY.md](SECURITY.md).
- Be kind. The [Code of Conduct](CODE_OF_CONDUCT.md) applies everywhere here.

## Run it

You need [Node.js](https://nodejs.org) 24. Fork the repository, clone your fork, then:

```sh
npm ci
npm run dev
```

The game is at `/oyun`. `/lab.html?lab=at` opens a single part on its own, in this case the horse. The other small scenes are in `src/labs`.

The code comments and design documents are in Turkish. [docs/MIMARI.md](docs/MIMARI.md) explains how the parts fit together. You can write your own comments, issues and pull requests in English or Turkish.

## Rules the code keeps

- **Look at the picture.** If your change can be seen, run the game and look. Add a before and after screenshot to the pull request.
- **Two languages.** Every text the player sees is written in Turkish and English: `t('Türkçe', 'English')`.
- **One name.** The name of the game and of the hero live only in `game.config.json`. The READMEs, `NOTICE` and the issue settings are generated: edit the templates in `assets-src/readme/sablon` and run `node assets-src/readme/uret.mjs --metin`.
- **No `Math.random`.** Use the seeded generator in `src/core/rng.ts`, so the same seed always gives the same world.
- **Keys come from the bindings.** Do not write a key into the code or a text, players can change them.
- **Multiplayer messages.** If you change one, raise `VERSION` in that game's `protocol.ts`.
- **Keep it light.** No new dependency for something a few lines can do.

## Before you send it

```sh
npm run typecheck
npm test
npm run check:name
```

Add a test for the behaviour you changed when it can be tested. Keep a pull request to one subject and say what you did not check.

## Art, sound and other people's work

Only add what you made or what has a licence that allows it, and write the source and licence in [docs/KAYNAKLAR.md](docs/KAYNAKLAR.md). Say so if you used an AI tool to make it.

## Licence

What you send is shared under the same [Apache License 2.0](LICENSE) as the project. You keep the copyright to your own work.
