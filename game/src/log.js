// Starlight Salvage — the discovery log.
// One clear job: record what the pilot found, in order, for the HUD panel.

export class DiscoveryLog {
  constructor(maxEntries = 9) {
    this.maxEntries = maxEntries;
    this.entries = [];
    this.totalFound = 0;
  }

  add(text, kind = 'info') {
    this.entries.push({ text, kind, at: new Date().toLocaleTimeString('en-GB') });
    if (this.entries.length > this.maxEntries) this.entries.shift();
    this.totalFound += 1;
    return this.entries[this.entries.length - 1];
  }

  addDiscovery(body, rewardText) {
    return this.add(`${body.name}: ${rewardText}`, 'find');
  }

  addFragment(index) {
    return this.add(`Beacon fragment ${index} recovered — the old chain wakes up`, 'fragment');
  }

  addScan(count) {
    if (count > 0) return this.add(`Scan pulse revealed ${count} site${count === 1 ? '' : 's'}`, 'scan');
    return this.add('Scan pulse: nothing new in range', 'scan');
  }

  clear() {
    this.entries = [];
    this.totalFound = 0;
  }
}
