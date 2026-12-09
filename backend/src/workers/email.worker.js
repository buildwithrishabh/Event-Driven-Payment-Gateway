import { Worker } from "bullmq";
import { redisClient } from "../config/redis.js";
import { sendVerificationEmail } from "../utils/mailer.js";
import { logger } from "../config/logger.js";

export const emailWorker = new Worker(
  "email-delivery",
  async (job) => {
    if (job.name === "send-verification-email") {
      const { to, name, verifyUrl } = job.data;
      await sendVerificationEmail({ to, name, verifyUrl });
      logger.info("Verification email job completed", { to, jobId: job.id });
    }
  },
  {
    connection: redisClient,
    concurrency: 5,
  },
);

emailWorker.on("failed", (job, err) => {
  logger.error("Email worker job failed", {
    jobId: job?.id,
    name: job?.name,
    error: err.message,
  });
});
