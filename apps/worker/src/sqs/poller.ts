import { DeleteMessageBatchCommand, ReceiveMessageCommand, type SQSClient } from '@aws-sdk/client-sqs';
import type { BatchResult, QueueRecord } from '../handlers/persist-booking.js';

/** Most messages SQS hands over in one receive. */
const BATCH_SIZE = 10;

/**
 * Local stand-in for Lambda's SQS trigger: receive a batch, hand it to the handler, delete what succeeded. Failed
 * messages are left alone; they come back after the visibility timeout (30 s) and reach the dead-letter queue after 5
 * tries, exactly as on AWS. Answers how many messages it received.
 */
export async function pollOnce(
  sqs: SQSClient,
  queueUrl: string,
  handle: (records: QueueRecord[]) => Promise<BatchResult>,
  waitSeconds = 20,
): Promise<number> {
  const { Messages = [] } = await sqs.send(
    new ReceiveMessageCommand({ QueueUrl: queueUrl, MaxNumberOfMessages: BATCH_SIZE, WaitTimeSeconds: waitSeconds }),
  );
  if (!Messages.length) return 0;
  const records = Messages.flatMap((m) => (m.MessageId && m.Body !== undefined ? [{ id: m.MessageId, body: m.Body }] : []));
  const { failedIds } = await handle(records);
  const done = Messages.filter((m) => m.MessageId && m.ReceiptHandle && !failedIds.includes(m.MessageId));
  if (done.length) {
    await sqs.send(
      new DeleteMessageBatchCommand({
        QueueUrl: queueUrl,
        Entries: done.map((m, i) => ({ Id: String(i), ReceiptHandle: m.ReceiptHandle })),
      }),
    );
  }
  return Messages.length;
}
