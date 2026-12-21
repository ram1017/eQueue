import { toBatchResponse } from './lambda.js';

describe('toBatchResponse', () => {
  it('reports only the failed messages, so Lambda retries just those', () => {
    expect(toBatchResponse({ failedIds: [] })).toEqual({ batchItemFailures: [] });
    expect(toBatchResponse({ failedIds: ['m2', 'm5'] })).toEqual({
      batchItemFailures: [{ itemIdentifier: 'm2' }, { itemIdentifier: 'm5' }],
    });
  });
});
