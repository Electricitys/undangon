# api

> An api server for Core application

## About

This project uses [Feathers](http://feathersjs.com). An open source framework for building APIs and real-time applications.

## Getting Started

1. Make sure you have this apps installed.

    - [NodeJS](https://nodejs.org/)
    - [npm](https://www.npmjs.com/)
    - [pnpm](https://pnpm.io)

2. Install your dependencies

    ```bash
    $ cd apps/api
    $ pnpm install
    ```

3. Start your app

    ```bash
    $ pnpm compile      # Compile TypeScript source
    $ pnpm migrate      # Run migrations to set up the database
    $ pnpm seed:plant   # Insert default initial for testing
    $ pnpm start
    ```

## Testing

Run `pnpm test` and all your tests in the `test/` directory will be run.

## Scaffolding

This app comes with a powerful command line interface for Feathers. Here are a few things it can do:

```
$ npx feathers help                           # Show all commands
$ npx feathers generate service               # Generate a new Service
```

## Help

For more information on all the things you can do with Feathers visit [docs.feathersjs.com](http://docs.feathersjs.com).
