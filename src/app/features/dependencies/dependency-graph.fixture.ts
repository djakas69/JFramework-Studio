export function largeDependencyFixture(size: number): string {
  return JSON.stringify({
    developerIntent: {
      proposals: Array.from({ length: size }, (_, i) => ({
        id: `SYN-${i}`,
        name: `Generated proposal ${i}`,
        ...(i ? { relatedIntent: 'SYN-0' } : {}),
      })),
    },
  });
}
