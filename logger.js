import pino from "pino";

// const usePretty = process.env.LOG_PRETTY === 'true' || process.env.NODE_ENV === 'development';
const usePretty = true

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  serializers: {
    err: (error) => {
      if (!error) return error;
      return {
        name: error.name,
        message: error.message,
        stack: error.stack,
        cause: error.cause,
      };
    }
  },
  ...(usePretty && {
    transport: {
      target: "pino-pretty",
      options: {
        colorize: true,
        translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
        ignore: "hostname",
      },
    },
  }),
});

export default logger;
