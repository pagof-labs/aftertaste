const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { assertIndexes } = require("./helper.cjs");
const { ADB, DataTypes } = require("../aftertaste/adb/adb");
const { ADBEntityDefinition } = require("../aftertaste/adb/adb-entity-definition");

const define = (name) =>
  new (class extends ADBEntityDefinition {
    tableName() {
      return name;
    }
    definition() {
      return { ...super.definition(), name: DataTypes.STRING };
    }
  })().createTable();

const Box = define("Box");
const Item = define("Item");
Box.hasMany(Item);
Item.belongsTo(Box);

let box, other, item, sibling;

beforeEach(() => {
  Box.truncate();
  Item.truncate();
  [box, other] = [Box.create({ name: "box" }), Box.create({ name: "other" })];
  [item, sibling] = [Item.create({ name: "item" }), Item.create({ name: "sibling" })];
  item.setBox(box);
  sibling.setBox(box);
});

const check = (inBox, inOther) => {
  assert.deepEqual(box.getItems(), inBox);
  assert.deepEqual(other.getItems(), inOther);
  assert.deepEqual(Item.findAllByField("BoxId", box.id), inBox);
  assertIndexes(ADB.dump());
};

test("setting the same row again does not add it twice", () => {
  item.setBox(box);
  item.update({ BoxId: box.id });
  check([item, sibling], []);
});

test("the setter moves a row", () => {
  item.setBox(other);
  check([sibling], [item]);
  assert.equal(item.getBox(), other);
});

test("update moves a row", () => {
  item.update({ name: "moved", BoxId: other.id });
  check([sibling], [item]);
  assert.equal(item.name, "moved");
});

test("a relation can be cleared", () => {
  item.setBox(null);
  sibling.update({ BoxId: null });
  check([], []);
  assert.equal(item.getBox(), null);
});

test("a deleted row is removed from the indexes", () => {
  item.destroy();
  check([sibling], []);
  assert.equal(Item.findById(item.id), null);
});

test("findByField returns the row, also for the indexed columns", () => {
  item.setBox(other);
  assert.equal(Item.findByField("BoxId", other.id), item);
  assert.equal(Item.findByField("id", item.id), item);
  assert.equal(Item.findByField("name", "item"), item);
  assert.equal(Item.findByField("BoxId", 99), null);
  item.setBox(box);
  assert.throws(() => Item.findByField("BoxId", box.id), /Multiple results/);
});
