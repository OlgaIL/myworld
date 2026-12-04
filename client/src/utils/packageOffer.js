const OFFER_PACKAGES = {
  start: { id: "start", amount: 20, price: 99 },
  mini: { id: "mini", amount: 50, price: 290 }
};

export function getProcessingPackageOffer(user) {
  if (!user || user.unlimitedAccess || user.processingEnabled || user.extendedAccessActive) {
    return null;
  }

  const freeRemaining = Math.max(Number(user.freeRemaining ?? user.recordsRemaining ?? 0), 0);
  const paidRemaining = Math.max(Number(user.paidRemaining ?? user.packageRemaining ?? 0), 0);
  const totalRemaining = Math.max(Number(user.totalRemaining ?? freeRemaining + paidRemaining), 0);

  if (totalRemaining > 3) {
    return null;
  }

  const paymentPackage = user.startPackageUsed ? OFFER_PACKAGES.mini : OFFER_PACKAGES.start;
  const trigger = totalRemaining === 0 ? "limit_reached" : "remaining_low";
  const balanceKind = paidRemaining > 0 || freeRemaining === 0 ? "paid" : "free";

  return {
    ...paymentPackage,
    trigger,
    remaining: totalRemaining,
    balanceKind
  };
}

export function getPackageOfferCopy(offer) {
  if (!offer) {
    return null;
  }

  if (offer.remaining === 0) {
    return {
      title: "Обработки закончились",
      text: `Добавьте ${offer.amount} обработок за ${offer.price} ₽, чтобы распознавать текст на фото.`,
      action: `Продолжить за ${offer.price} ₽`
    };
  }

  const title = offer.remaining === 1
    ? "Осталась последняя обработка"
    : `Осталось ${offer.remaining} обработки`;

  return {
    title,
    text: offer.remaining === 1
      ? "Пополните баланс сейчас, чтобы обработать следующие фото."
      : "Чтобы продолжить работу без перерыва, можно заранее пополнить баланс.",
    action: `Купить ${offer.amount} обработок за ${offer.price} ₽`
  };
}
