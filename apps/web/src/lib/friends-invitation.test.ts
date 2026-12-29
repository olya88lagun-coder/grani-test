import { describe, expect, it } from "vitest";
import { FRIEND_INVITE_TEXT, friendInviteMessage, remainingFriendsLabel } from "./friends-invitation";
describe("friends invitation", () => {
  it("includes a single reusable invitation address and describes anonymity", () => {
    const url = "https://grani-test.ru/f/example";
    expect(friendInviteMessage(url)).toBe(FRIEND_INVITE_TEXT + "\n\n" + url);
    expect(FRIEND_INVITE_TEXT).toContain("Без регистрации");
  });
  it.each([[3, "Осталось 3 ответа до сравнения."], [2, "Осталось 2 ответа до сравнения."], [1, "Остался 1 ответ до сравнения."], [0, "Можно пригласить ещё друзей."]] as const)("describes %s remaining", (count, text) => {
    expect(remainingFriendsLabel(count)).toBe(text);
  });
});
