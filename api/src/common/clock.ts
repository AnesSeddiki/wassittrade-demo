/**
 * "What time is it?" as a dependency. The fake-order rules depend on time
 * ("3 orders in 10 minutes"); injecting the clock lets a test move time
 * forward instead of sleeping.
 */
export abstract class Clock {
  abstract now(): Date;
}

export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
