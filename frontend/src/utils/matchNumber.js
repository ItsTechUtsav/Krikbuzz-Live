export function getDisplayMatchNumber(cycleNumber) {
  if (!Number.isSafeInteger(cycleNumber) || cycleNumber < 1) {
    return "--";
  }

  return ((cycleNumber - 1) % 100) + 1;
}
