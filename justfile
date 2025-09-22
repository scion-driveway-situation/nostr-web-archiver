build-dev:
    npx webpack --mode development

build:
    npx webpack --mode production

dev:
    NODE_ENV=development npx webpack --mode=development --watch

lint:
    npx eslint ./src/ webpack.config.js

format:
    npx prettier --write ./
