// One job at a time: a call while it runs does not start a second run beside it. The job runs once more
// when it is done, and every caller waits for that last run. No Obsidian parts, so it can be tested.

/** A function that runs [job] one at a time. A call while it runs asks for one more run after it. */
export function oneAtATime(job: () => Promise<void>): () => Promise<void> {
	let running: Promise<void> | null = null;
	let again = false;
	return () => {
		if (running) {
			again = true;
			return running;
		}
		running = (async () => {
			try {
				do {
					again = false;
					await job();
				} while (again);
			} finally {
				running = null;
				again = false;
			}
		})();
		return running;
	};
}
