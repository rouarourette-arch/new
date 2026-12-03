/** A small monotonic gate for ignoring stale asynchronous responses. */
export class RequestSequence {
  private sequence = 0;

  next(): number {
    this.sequence += 1;
    return this.sequence;
  }

  invalidate(): number {
    return this.next();
  }

  isCurrent(requestId: number): boolean {
    return requestId === this.sequence;
  }

  get current(): number {
    return this.sequence;
  }
}
