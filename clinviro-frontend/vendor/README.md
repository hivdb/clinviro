# `@hivdb` packages

These are builds of the packages in [icosa](https://github.com/hivdb/icosa),
branch `ts-react-19-refactor`. They are kept here because the packages are not
published on npm yet.

To update one, run `yarn build` in icosa, then `yarn pack -o <file>.tgz` in the
folder of the package, put the file here and run
`npm install ./vendor/<file>.tgz` in `clinviro-frontend/`.

Once the packages are on npm, replace the `file:` entries in `package.json` with
versions and delete this folder.
