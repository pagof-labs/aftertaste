class Deltas {
  deltas = {};

  set(entityDelta) {
    if (entityDelta.name) {
      if (!this.deltas[entityDelta.className]) {
        this.deltas[entityDelta.className] = {};
      }
      this.deltas[entityDelta.className][entityDelta.name] = entityDelta;
    }
  }

  setAll(deltas) {
    this.deltas = deltas;
  }

  clear() {
    this.deltas = {};
  }
}

exports.deltas = new Deltas();
