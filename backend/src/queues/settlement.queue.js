import { Queue } from "bullmq";
import { redisClient } from "../config/redis.js";

export const SETTLEMENT_QUEUE_NAME = "settlement-process";

export const settlementQueue = new Queue(SETTLEMENT_QUEUE_NAME, {
  connection: redisClient,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 3000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
});
