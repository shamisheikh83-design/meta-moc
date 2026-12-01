import assert from "node:assert/strict";
import { describe, test } from "bun:test";
import { moveAccessUserInOrder, sortAccessUsers } from "../src/lib/optivisit-access.ts";

const user = (id, name, role, username = id) => ({ id, name, role, username });
const users = [
  user("m", "Mina", "Member"),
  user("s", "Zara", "Super Admin"),
  user("a2", "Zed", "Admin"),
  user("a", "Ali", "Admin"),
  user("g", "Bilal", "Guest"),
  user("b", "Aisha", "Agent"),
];

describe("Access Level Control user sorting", () => {
  test("sorts roles in the built-in role order and names alphabetically within roles", () => {
    assert.deepEqual(sortAccessUsers(users, "role").map(({ id }) => id), ["s", "a", "a2", "b", "m", "g"]);
  });

  test("sorts all users A–Z by name", () => {
    assert.deepEqual(sortAccessUsers(users, "name").map(({ id }) => id), ["b", "a", "g", "m", "s", "a2"]);
  });

  test("keeps manual order, appends new users, and drops removed users", () => {
    const currentUsers = [users[0], users[1], users[3]];
    assert.deepEqual(sortAccessUsers(currentUsers, "manual", ["a", "removed", "m"]).map(({ id }) => id), ["a", "m", "s"]);
  });

  test("moves one user up or down without changing boundary positions", () => {
    const order = ["a", "b", "c"];
    assert.deepEqual(moveAccessUserInOrder(order, "c", -1), ["a", "c", "b"]);
    assert.deepEqual(moveAccessUserInOrder(order, "a", -1), order);
    assert.deepEqual(moveAccessUserInOrder(order, "missing", 1), order);
  });
});