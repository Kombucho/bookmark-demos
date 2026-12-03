// A 2D toy of abliteration. The refusal direction is the difference of two
// means. Projecting it out of a weight row removes that component.
// The post says an abliteration changed 39 BF16 tensors. This file does not
// know which ones. It only edits the matrices the caller selects.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ErgoAblate = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function unit(a, b, c) {
    let n = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(c + 1, 1274126177)) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function mean(points) {
    let x = 0;
    let y = 0;
    for (let i = 0; i < points.length; i++) {
      x += points[i][0];
      y += points[i][1];
    }
    return [x / points.length, y / points.length];
  }

  function normalize(vector) {
    const length = Math.hypot(vector[0], vector[1]);
    if (!length) return [0, 0];
    return [vector[0] / length, vector[1] / length];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1];
  }

  function refusalDirection(harmless, harmful) {
    const from = mean(harmless);
    const to = mean(harmful);
    return normalize([to[0] - from[0], to[1] - from[1]]);
  }

  function projectOut(row, direction) {
    const along = dot(row, direction);
    return [row[0] - along * direction[0], row[1] - along * direction[1]];
  }

  function projectMatrix(matrix, direction) {
    return matrix.map(function (row) { return projectOut(row, direction); });
  }

  function ablate(tensors, direction, which) {
    return tensors.map(function (matrix, index) {
      if (which && which[index]) return projectMatrix(matrix, direction);
      return matrix.map(function (row) { return row.slice(); });
    });
  }

  function changedTensors(before, after) {
    let count = 0;
    for (let i = 0; i < before.length; i++) {
      let same = before[i].length === after[i].length;
      for (let r = 0; same && r < before[i].length; r++) {
        if (before[i][r][0] !== after[i][r][0] || before[i][r][1] !== after[i][r][1]) same = false;
      }
      if (!same) count += 1;
    }
    return count;
  }

  function toyClouds() {
    const harmless = [];
    const harmful = [];
    for (let i = 0; i < 18; i++) {
      harmless.push([-1.25 + unit(i, 1, 0) * 0.95, -0.25 + unit(i, 2, 0) * 0.85]);
      harmful.push([1.15 + unit(i, 3, 0) * 0.75, 0.1 + unit(i, 4, 0) * 0.7]);
    }
    return { harmless: harmless, harmful: harmful };
  }

  function toyTensors() {
    const tensors = [];
    for (let t = 0; t < 6; t++) {
      const rows = [];
      for (let r = 0; r < 4; r++) {
        rows.push([0.25 + unit(t, r, 5) * 1.45, -0.7 + unit(t, r, 6) * 1.35]);
      }
      tensors.push(rows);
    }
    return tensors;
  }

  return {
    mean: mean,
    normalize: normalize,
    dot: dot,
    refusalDirection: refusalDirection,
    projectOut: projectOut,
    projectMatrix: projectMatrix,
    ablate: ablate,
    changedTensors: changedTensors,
    toyClouds: toyClouds,
    toyTensors: toyTensors,
  };
});
