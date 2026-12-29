export const FRIEND_INVITE_TEXT = "Привет! Поможешь мне узнать, как меня видят друзья? В «Гранях» есть короткая анкета обо мне — 20 вопросов, около 3 минут. Без регистрации, ответы анонимны. Я увижу только среднее по нескольким друзьям. Спасибо!";

export function friendInviteMessage(url: string): string {
  return `${FRIEND_INVITE_TEXT}\n\n${url}`;
}

export function remainingFriendsLabel(remaining: number): string {
  if (remaining <= 0) return "Можно пригласить ещё друзей.";
  if (remaining === 1) return "Остался 1 ответ до сравнения.";
  return `Осталось ${remaining} ответа до сравнения.`;
}
