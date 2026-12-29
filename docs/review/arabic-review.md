# Arabic copy for native review

Strings added in Phase 4, Phase 5 and the receipt designer (Phase 6). Each row shows the English source and the current Arabic. Edit `shared/locales/ar/common.json` for any correction; keys must stay identical to `en`.

## Phase 4 (72 strings)

| Key | English | Arabic (current) | Reviewer note |
|---|---|---|---|
| `checkout.customer.firstVisit` | First visit | الزيارة الأولى | |
| `checkout.customer.itemCount` | {{count}} items | {{count}} قطعة | |
| `checkout.customer.phoneCustomer` | Phone customer | عميل برقم الهاتف | |
| `checkout.customer.recent` | Recent purchases | آخر المشتريات | |
| `checkout.customer.title` | Customer | العميل | |
| `checkout.customer.totalSpend` | Total spend | إجمالي الإنفاق | |
| `checkout.customer.usualSize` | Usual size | المقاس المعتاد | |
| `checkout.customer.visits` | Visits | الزيارات | |
| `checkout.loyaltyPointsAvailable` | {{points}} loyalty points available | {{points}} نقطة ولاء متاحة | |
| `checkout.storeCreditAvailable` | {{amount}} store credit available | رصيد متجر بقيمة {{amount}} متاح | |
| `common.saved` | Saved | تم الحفظ | |
| `customerSearch.phone.add` | Add customer | إضافة العميل | |
| `customerSearch.phone.failed` | Customer could not be saved | تعذّر حفظ العميل | |
| `customerSearch.phone.invalid` | Enter a valid phone number | أدخل رقم هاتف صحيحًا | |
| `customerSearch.phone.label` | Phone number | رقم الهاتف | |
| `customerSearch.phone.nameLabel` | Customer name | اسم العميل | |
| `customerSearch.phone.namePlaceholder` | Name (optional) | الاسم (اختياري) | |
| `customerSearch.phone.placeholder` | Phone number | رقم الهاتف | |
| `customerSearch.phone.title` | Quick add by phone | إضافة سريعة برقم الهاتف | |
| `payment.cardVoid.confirmCancel` | A card charge could not be voided ({{ids}}). Check the terminal. Cancel again to confirm and leave it for manual reversal. | تعذّر إلغاء معاملة البطاقة ({{ids}}). راجع جهاز الدفع. اضغط الإلغاء مرة أخرى للتأكيد وترك المعاملة للإلغاء اليدوي. | |
| `payment.cardVoid.removeFailed` | The card charge {{id}} could not be voided, so the line was kept. Reverse it on the terminal first. | تعذّر إلغاء معاملة البطاقة {{id}}، لذلك بقي السطر. ألغِ المعاملة من جهاز الدفع أولاً. | |
| `payment.giftCard.addToSale` | Add to sale | إضافة إلى البيع | |
| `payment.giftCard.amount` | Amount ({{currency}}) | المبلغ ({{currency}}) | |
| `payment.giftCard.balance` | Balance: {{amount}} | الرصيد: {{amount}} | |
| `payment.giftCard.check` | Check | تحقق | |
| `payment.giftCard.checkBalance` | Check balance | التحقق من الرصيد | |
| `payment.giftCard.code` | Gift card code | رمز بطاقة الهدايا | |
| `payment.giftCard.codePlaceholder` | Gift card code | رمز بطاقة الهدايا | |
| `payment.giftCard.errors.alreadyReversed` | This redemption has already been reversed | تم عكس هذا الاسترداد بالفعل | |
| `payment.giftCard.errors.codeRequired` | Enter the gift card code | أدخل رمز بطاقة الهدايا | |
| `payment.giftCard.errors.generic` | Gift card action failed | فشل إجراء بطاقة الهدايا | |
| `payment.giftCard.errors.invalidAmount` | Enter an amount above zero | أدخل مبلغًا أكبر من صفر | |
| `payment.giftCard.errors.issueFailed` | Gift card could not be created | تعذّر إنشاء بطاقة الهدايا | |
| `payment.giftCard.errors.noBalance` | This gift card has no balance left | لا يوجد رصيد متبقٍ في بطاقة الهدايا هذه | |
| `payment.giftCard.errors.notFound` | Gift card not found | بطاقة الهدايا غير موجودة | |
| `payment.giftCard.errors.notRedeemable` | No gift card redemption to reverse | لا يوجد استرداد لبطاقة الهدايا لعكسه | |
| `payment.giftCard.issuedBody` | Give this code to the customer:
{{codes}} | أعطِ هذا الرمز للعميل:
{{codes}} | |
| `payment.giftCard.issuedTitle` | Gift card issued | تم إصدار بطاقة الهدايا | |
| `payment.giftCard.productName` | Gift card | بطاقة هدايا | |
| `payment.giftCard.sell` | Sell gift card | بيع بطاقة هدايا | |
| `payment.giftCard.sellHint` | The card is created when this sale is paid. | تُنشأ البطاقة عند دفع هذا البيع. | |
| `payment.giftCard.title` | Gift card | بطاقة هدايا | |
| `payment.methods.cardTerminal` | Card Terminal ({{provider}}) | جهاز البطاقات ({{provider}}) | |
| `payment.methods.cashDescription` | Accept physical cash and calculate change | قبول الدفع النقدي وحساب الباقي | |
| `payment.methods.nfcDescription` | Customer taps card or device to pay | يقرّب العميل البطاقة أو الجهاز للدفع | |
| `payment.methods.payWith` | Pay with {{method}} | الدفع بـ {{method}} | |
| `payment.methods.tapToPay` | Tap to Pay ({{provider}}) | الدفع باللمس ({{provider}}) | |
| `payment.methods.terminalDescription` | Customer presents card to the reader | يقدّم العميل البطاقة إلى القارئ | |
| `payment.methods.terminalOffline` | Terminal not connected — tap to connect | الجهاز غير متصل — اضغط للاتصال | |
| `payment.redemption.reversalFailed` | Some points, store credit or gift card balance could not be put back. Check the customer's balance before continuing. | تعذّر إعادة بعض النقاط أو رصيد المتجر أو رصيد بطاقة الهدايا. تحقّق من رصيد العميل قبل المتابعة. | |
| `payment.split.addPayment` | Add Payment | إضافة دفعة | |
| `payment.split.amountLabel` | Split payment amount | مبلغ الدفعة المقسّمة | |
| `payment.split.amountPlaceholder` | Amount (max {{amount}}) | المبلغ (بحد أقصى {{amount}}) | |
| `payment.split.collected` | Collected | المحصّل | |
| `payment.split.completeSale` | Complete Sale | إتمام البيع | |
| `payment.split.credit` | Credit ({{amount}}) | رصيد ({{amount}}) | |
| `payment.split.orderTotal` | Order Total | إجمالي الطلب | |
| `payment.split.points` | Points ({{points}}) | نقاط ({{points}}) | |
| `payment.split.remaining` | Remaining | المتبقي | |
| `payment.split.removeLine` | Remove payment line | إزالة سطر الدفع | |
| `payment.split.title` | Split Payment | تقسيم الدفع | |
| `payment.tenders.card` | Card | بطاقة | |
| `payment.tenders.cash` | Cash | نقدًا | |
| `payment.tenders.gift_card` | Gift card | بطاقة هدايا | |
| `payment.tenders.loyalty` | Loyalty points | نقاط الولاء | |
| `payment.tenders.store_credit` | Store credit | رصيد المتجر | |
| `payment.tenders.terminal` | Terminal | الجهاز | |
| `settings.posConfig.payments.default` | Default method | الطريقة الافتراضية | |
| `settings.posConfig.payments.description` | Choose which payment methods cashiers can take. The default is preselected at checkout. | اختر طرق الدفع التي يقبلها الكاشير. الطريقة الافتراضية تُختار مسبقًا عند الدفع. | |
| `settings.posConfig.payments.enabled` | {{tender}} enabled | تفعيل {{tender}} | |
| `settings.posConfig.payments.noneEnabled` | Turn on at least one payment method. | فعّل طريقة دفع واحدة على الأقل. | |
| `settings.posConfig.payments.title` | Payment methods | طرق الدفع | |

## Phase 5 (24 strings)

| Key | English | Arabic (current) | Reviewer note |
|---|---|---|---|
| `receipt.close` | Close | إغلاق | |
| `receipt.gift.off` | Gift Receipt: OFF | إيصال هدية: غير مفعّل | |
| `receipt.gift.on` | Gift Receipt: ON (Prices Hidden) | إيصال هدية: مفعّل (الأسعار مخفية) | |
| `receipt.print` | Print Receipt | طباعة الإيصال | |
| `receipt.title` | Order Receipt | إيصال الطلب | |
| `returns.exchange.noPrinter` | No printer connected. Connect a printer in Settings to print the receipt. | لا توجد طابعة متصلة. وصّل طابعة من الإعدادات لطباعة الإيصال. | |
| `returns.exchange.printFailed` | Could not print the exchange receipt. | تعذّرت طباعة إيصال الاستبدال. | |
| `returns.exchange.printReceipt` | Print exchange receipt | طباعة إيصال الاستبدال | |
| `returns.find.empty` | No sales found | لا توجد عمليات بيع | |
| `returns.find.placeholder` | Receipt barcode, order number, phone or date (YYYY-MM-DD) | باركود الإيصال أو رقم الطلب أو الهاتف أو التاريخ (YYYY-MM-DD) | |
| `returns.find.search` | Search | بحث | |
| `returns.find.title` | Find a sale | البحث عن عملية بيع | |
| `returns.policy.finalSale` | Final sale | بيع نهائي | |
| `returns.policy.finalSaleToggle` | Final sale (non-returnable) | بيع نهائي (غير قابل للإرجاع) | |
| `returns.policy.overrideCancel` | Cancel | إلغاء | |
| `returns.policy.overrideConfirm` | Override and return | تجاوز وإرجاع | |
| `returns.policy.overrideDenied` | A manager with return override permission must approve this, with a reason. | يجب أن يوافق مدير لديه صلاحية تجاوز الإرجاع، مع ذكر السبب. | |
| `returns.policy.overrideReason` | Reason for override | سبب التجاوز | |
| `returns.policy.overrideReasonPlaceholder` | e.g. faulty on arrival | مثال: عيب عند الاستلام | |
| `returns.policy.overrideTitle` | Return policy override | تجاوز سياسة الإرجاع | |
| `returns.policy.windowExpired` | Return window expired | انتهت مدة الإرجاع | |
| `returns.swap.button` | Swap size or colour | استبدال المقاس أو اللون | |
| `settings.posConfig.returns.windowDays` | Return window (days) | مدة الإرجاع (بالأيام) | |
| `settings.posConfig.returns.windowDaysHint` | Sales older than this are not returnable without a manager override. | لا يمكن إرجاع المبيعات الأقدم من هذه المدة إلا بتجاوز من المدير. | |

## Phase 6: receipt designer (63 strings)

Receipt labels printed on paper and shown on screen and in the designer preview, the designer screen text, and the default receipt footer, return policy and gift note text (these defaults are stored in `features/hardware/domain/receiptDefaults.ts`, and the owner can change them in settings).

| Key | English | Arabic (current) | Reviewer note |
|---|---|---|---|
| `receiptPrint.orderNumber` | Order # | رقم الطلب | |
| `receiptPrint.date` | Date | التاريخ | |
| `receiptPrint.cashier` | Cashier | أمين الصندوق | |
| `receiptPrint.customer` | Customer | العميل | |
| `receiptPrint.salesperson` | Salesperson | البائع | |
| `receiptPrint.tax` | Tax | الضريبة | |
| `receiptPrint.subtotal` | Subtotal | المجموع الفرعي | |
| `receiptPrint.total` | Total | الإجمالي | |
| `receiptPrint.sku` | SKU | رمز المنتج | |
| `receiptPrint.was` | Was | السعر السابق | |
| `receiptPrint.layaway` | Layaway | الحجز بالتقسيط | |
| `receiptPrint.layawayTotal` | Layaway total | إجمالي الحجز | |
| `receiptPrint.layawayPaid` | Paid so far | المدفوع حتى الآن | |
| `receiptPrint.layawayBalance` | Balance due | المتبقي | |
| `receiptPrint.layawayDue` | Due | تاريخ الاستحقاق | |
| `receiptPrint.alterations` | Alteration | تعديل | |
| `receiptPrint.alterationFee` | Fee | الرسوم | |
| `receiptPrint.alterationDue` | Due | موعد الاستلام | |
| `receiptPrint.loyaltyEarned` | Points earned | نقاط مكتسبة | |
| `receiptPrint.loyaltyBalance` | Points balance | رصيد النقاط | |
| `receiptPrint.barcode` | Receipt barcode | باركود الإيصال | |
| `receiptPrint.returnPolicyHeading` | Return policy | سياسة الإرجاع | |
| `receiptPrint.giftNoteHeading` | Gift receipt | إيصال هدية | |
| `receiptPrint.layawayDeposit` | Layaway deposit | عربون حجز | |
| `settings.receipt.designer.title` | Receipt Designer | مصمم الإيصال | |
| `settings.receipt.designer.description` | Choose what appears on printed and previewed receipts, and the text printed in each language. | اختر ما يظهر في الإيصالات المطبوعة والمعاينة، والنص المطبوع بكل لغة. | |
| `settings.receipt.designer.printLanguage` | Receipt language | لغة الإيصال | |
| `settings.receipt.designer.printLanguageDescription` | Language used for the receipt labels, footer and policy text. | اللغة المستخدمة لعناوين الإيصال وتذييله ونص سياسة الإرجاع. | |
| `settings.receipt.designer.languageEn` | English | الإنجليزية | |
| `settings.receipt.designer.languageAr` | Arabic | العربية | |
| `settings.receipt.designer.sectionsTitle` | Receipt content | محتوى الإيصال | |
| `settings.receipt.designer.sectionsDescription` | Turn each block on or off. Changes apply to the next receipt printed. | فعّل أو أوقف كل جزء. تسري التغييرات على الإيصال التالي. | |
| `settings.receipt.designer.sections.sizeColour` | Size and colour | المقاس واللون | |
| `settings.receipt.designer.sections.sku` | SKU | رمز المنتج | |
| `settings.receipt.designer.sections.customer` | Customer | العميل | |
| `settings.receipt.designer.sections.salesperson` | Salesperson | البائع | |
| `settings.receipt.designer.sections.barcode` | Receipt barcode | باركود الإيصال | |
| `settings.receipt.designer.sections.discounts` | Discounts and promotions | الخصومات والعروض | |
| `settings.receipt.designer.sections.originalPrice` | Original (was) price | السعر الأصلي | |
| `settings.receipt.designer.sections.returnPolicy` | Return policy and gift note | سياسة الإرجاع وملاحظة الهدية | |
| `settings.receipt.designer.sections.layaway` | Layaway deposit and balance | عربون الحجز والمتبقي | |
| `settings.receipt.designer.sections.alterations` | Alteration requests | طلبات التعديل | |
| `settings.receipt.designer.sections.loyalty` | Loyalty points | نقاط الولاء | |
| `settings.receipt.designer.on` | ON | تشغيل | |
| `settings.receipt.designer.off` | OFF | إيقاف | |
| `settings.receipt.designer.textTitle` | Receipt text | نص الإيصال | |
| `settings.receipt.designer.textDescription` | Edit the footer and policy text for each language. Leave a line empty to hide it. | عدّل نص التذييل وسياسة الإرجاع لكل لغة. اترك السطر فارغاً لإخفائه. | |
| `settings.receipt.designer.editLanguage` | Edit text in | تحرير النص باللغة | |
| `settings.receipt.designer.footerLine1` | Footer line 1 | سطر التذييل 1 | |
| `settings.receipt.designer.footerLine2` | Footer line 2 | سطر التذييل 2 | |
| `settings.receipt.designer.footerLine3` | Footer line 3 | سطر التذييل 3 | |
| `settings.receipt.designer.returnPolicyText` | Return policy text | نص سياسة الإرجاع | |
| `settings.receipt.designer.returnPolicyHint` | Use {{days}} where the return window in days should appear. | استخدم {{days}} حيث يجب أن تظهر مدة الإرجاع بالأيام. | |
| `settings.receipt.designer.giftNote` | Gift receipt note | ملاحظة إيصال الهدية | |
| `settings.receipt.designer.saveText` | Save text | حفظ النص | |
| `settings.receipt.designer.textSaved` | Receipt text saved | تم حفظ نص الإيصال | |
| `settings.receipt.designer.previewTitle` | Preview | المعاينة | |
| `settings.receipt.designer.previewDescription` | A sample receipt using your current settings. | إيصال نموذجي باستخدام إعداداتك الحالية. | |
| `settings.receipt.designer.barcodePlaceholder` | Barcode | باركود | |
| `receipt.defaults.footerLine1` | Thank you for your purchase! | شكراً لتسوقكم معنا! | |
| `receipt.defaults.footerLine2` | Please come again | نتطلع لزيارتكم مجدداً | |
| `receipt.defaults.returnPolicy` | Returns within {{days}} days with this receipt. Final sale items cannot be returned. | الإرجاع خلال {{days}} يوماً مع هذا الإيصال. البضائع المباعة نهائياً لا تُرجع. | |
| `receipt.defaults.giftNote` | Gift receipt: no prices shown. | إيصال هدية: الأسعار غير معروضة. | |

## Phase 7: payment methods (40 strings)

Owner-defined payment methods (InstaPay, Vodafone Cash): settings section, checkout buttons, transfer photo and reference messages, and the one-tap label.

| Key | English | Arabic (current) | Reviewer note |
|---|---|---|---|
| `paymentMethods.title` | Payment methods | طرق الدفع | |
| `paymentMethods.hint` | Add the payment methods your store accepts outside the card and cash tenders, such as InstaPay or Vodafone Cash. | أضف طرق الدفع التي يقبلها متجرك غير البطاقة والنقد، مثل إنستاباي أو فودافون كاش. | |
| `paymentMethods.empty` | No payment methods yet. | لا توجد طرق دفع بعد. | |
| `paymentMethods.edit` | Edit | تعديل | |
| `paymentMethods.flags.reference` | Reference required | رقم المرجع مطلوب | |
| `paymentMethods.flags.photo` | Transfer photo required | صورة التحويل مطلوبة | |
| `paymentMethods.flags.none` | No reference or photo required | لا يلزم رقم مرجع أو صورة | |
| `paymentMethods.fields.enabled` | Enabled | مفعّلة | |
| `paymentMethods.fields.showAtCheckout` | Show at checkout | إظهارها عند الدفع | |
| `paymentMethods.fields.nameEn` | Name (English) | الاسم (بالإنجليزية) | |
| `paymentMethods.fields.nameAr` | Name (Arabic) | الاسم (بالعربية) | |
| `paymentMethods.fields.requiresReference` | Requires a reference number | يتطلب رقم مرجع | |
| `paymentMethods.fields.requiresPhoto` | Requires a transfer photo | يتطلب صورة للتحويل | |
| `paymentMethods.form.addTitle` | Add a payment method | إضافة طريقة دفع | |
| `paymentMethods.form.editTitle` | Edit payment method | تعديل طريقة الدفع | |
| `paymentMethods.form.add` | Add method | إضافة طريقة | |
| `paymentMethods.delete.action` | Delete | حذف | |
| `paymentMethods.delete.confirmTitle` | Delete payment method? | حذف طريقة الدفع؟ | |
| `paymentMethods.delete.confirmBody` | {{name}} will no longer be offered at checkout. Past sales keep their records. | لن تُعرض {{name}} عند الدفع بعد الآن. تحتفظ المبيعات السابقة بسجلاتها. | |
| `paymentMethods.errors.nameEnRequired` | Enter the English name. | أدخل الاسم بالإنجليزية. | |
| `paymentMethods.errors.nameArRequired` | Enter the Arabic name. | أدخل الاسم بالعربية. | |
| `paymentMethods.errors.nameTooLong` | Names must be 40 characters or fewer. | يجب ألا يتجاوز الاسم 40 حرفاً. | |
| `paymentMethods.errors.duplicateName` | A payment method with this name already exists. | توجد طريقة دفع بهذا الاسم بالفعل. | |
| `paymentMethods.errors.notFound` | This payment method no longer exists. | طريقة الدفع هذه لم تعد موجودة. | |
| `paymentMethods.errors.generic` | Could not save. Try again. | تعذر الحفظ. حاول مرة أخرى. | |
| `paymentMethods.errors.load` | Could not load payment methods. | تعذر تحميل طرق الدفع. | |
| `paymentMethods.reference.label` | Transfer reference | رقم مرجع التحويل | |
| `paymentMethods.reference.placeholder` | Reference (optional) | المرجع (اختياري) | |
| `paymentMethods.reference.requiredPlaceholder` | Transfer reference | رقم مرجع التحويل | |
| `paymentMethods.reference.required` | Enter the transfer reference to add this payment. | أدخل رقم مرجع التحويل لإضافة هذه الدفعة. | |
| `paymentMethods.proof.take` | Take transfer photo | التقاط صورة التحويل | |
| `paymentMethods.proof.retake` | Retake photo | إعادة التقاط الصورة | |
| `paymentMethods.proof.remove` | Remove photo | إزالة الصورة | |
| `paymentMethods.proof.previewLabel` | Transfer photo | صورة التحويل | |
| `paymentMethods.proof.cameraTitle` | Transfer confirmation | تأكيد التحويل | |
| `paymentMethods.proof.permissionNeeded` | Camera access is needed to photograph the transfer confirmation. | نحتاج إذن الكاميرا لتصوير تأكيد التحويل. | |
| `paymentMethods.proof.grantPermission` | Allow camera | السماح بالكاميرا | |
| `paymentMethods.proof.capture` | Capture | التقاط | |
| `paymentMethods.proof.failed` | Could not save the photo. Try again. | تعذر حفظ الصورة. حاول مرة أخرى. | |
| `paymentMethods.quickPayDescription` | Pay the full balance with this method | ادفع الرصيد كاملاً بهذه الطريقة | |
