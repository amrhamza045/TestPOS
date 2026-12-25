# Graph Report - NewRetail (2026-12-25)

## Corpus Check

- 723 files · ~424,992 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary

- 6799 nodes · 20923 edges · 238 communities (168 shown, 70 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 356 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)

- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99
- Community 100
- Community 101
- Community 102
- Community 103
- Community 104
- Community 105
- Community 106
- Community 107
- Community 108
- Community 109
- Community 110
- Community 111
- Community 112
- Community 113
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 119
- Community 120
- Community 121
- Community 122
- Community 123
- Community 124
- Community 125
- Community 126
- Community 127
- Community 128
- Community 129
- Community 130
- Community 131
- Community 132
- Community 133
- Community 134
- Community 135
- Community 136
- Community 137
- Community 138
- Community 139
- Community 140
- Community 141
- Community 142
- Community 143
- Community 144
- Community 145
- Community 146
- Community 147
- Community 148
- Community 149
- Community 150
- Community 151
- Community 152
- Community 153
- Community 154
- Community 155
- Community 156
- Community 157
- Community 158
- Community 159
- Community 160
- Community 161
- Community 162
- Community 163
- Community 164
- Community 165
- Community 166
- Community 167
- Community 168
- Community 169
- Community 170
- Community 171
- Community 172
- Community 173
- Community 174
- Community 175
- Community 176
- Community 177
- Community 178
- Community 179
- Community 180
- Community 181
- Community 182
- Community 183
- Community 184
- Community 185
- Community 186
- Community 187
- Community 188
- Community 189
- Community 190
- Community 191
- Community 192
- Community 193
- Community 194
- Community 195
- Community 196
- Community 197
- Community 198
- Community 199
- Community 200
- Community 201
- Community 202
- Community 203
- Community 204
- Community 205
- Community 206
- Community 207
- Community 208
- Community 209
- Community 210
- Community 211
- Community 212
- Community 213
- Community 214
- Community 215
- Community 216
- Community 217
- Community 218
- Community 219
- Community 220
- Community 221
- Community 222
- Community 223
- Community 224
- Community 225
- Community 226
- Community 227
- Community 228
- Community 229
- Community 232
- Community 233
- Community 234
- Community 235
- Community 236
- Community 237

## God Nodes (most connected - your core abstractions)

1. `react` - 262 edges
2. `useTranslate()` - 245 edges
3. `react-native` - 241 edges
4. `LoggerFactory` - 196 edges
5. `ECommercePlatform` - 192 edges
6. `spacing` - 138 edges
7. `lightColors` - 124 edges
8. `typography` - 119 edges
9. `Product` - 114 edges
10. `borderRadius` - 114 edges

## Surprising Connections (you probably didn't know these)

- `OrderHistoryScreenProps` --inherits--> `MoreStackScreenProps` [EXTRACTED]
  features/orders-sync/screens/OrderHistoryScreen.tsx → app/navigation/types.ts
- `ActionDefinition` --references--> `UserRole` [EXTRACTED]
  shared/utils/actionRegistry.ts → features/authentication/repositories/UserRepository.ts
- `quickAction()` --calls--> `interactionStyle()` [EXTRACTED]
  features/checkout/components/MainMenu.tsx → shared/utils/theme.ts
- `PlatformTokenWarmupResult` --references--> `ECommercePlatform` [EXTRACTED]
  features/platform-clients/services/token/TokenUtils.ts → shared/utils/platforms.ts
- `fmt()` --calls--> `formatMoney()` [EXTRACTED]
  features/reporting/components/FinanceOpsReportTab.tsx → shared/utils/money.ts

## Import Cycles

- 2-file cycle: `features/payments/contexts/StripeTerminalBridge.tsx -> features/payments/contexts/StripeTerminalBridgeImpl.tsx -> features/payments/contexts/StripeTerminalBridge.tsx`
- 2-file cycle: `features/authentication/repositories/InstoreApiUserRepository.ts -> features/authentication/repositories/UserRepository.ts -> features/authentication/repositories/InstoreApiUserRepository.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/bigCommerceRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/CommercefullRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/magentoRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/OfflineRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/PlatformRefundServiceInterface.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/PrestaShopRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/shopifyRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/syliusRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/wixRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/returns/services/refunds/RefundService.ts -> features/returns/services/refunds/platforms/wooCommerceRefundService.ts -> features/returns/services/refunds/RefundService.ts`
- 2-file cycle: `features/orders-sync/repositories/InstoreApiOrderItemRepository.ts -> features/orders-sync/repositories/OrderItemRepository.ts -> features/orders-sync/repositories/InstoreApiOrderItemRepository.ts`
- 2-file cycle: `features/orders-sync/repositories/InstoreApiOrderRepository.ts -> features/orders-sync/repositories/OrderRepository.ts -> features/orders-sync/repositories/InstoreApiOrderRepository.ts`
- 2-file cycle: `features/orders-sync/repositories/OfflineOrderRepository.ts -> features/orders-sync/repositories/OrderRepository.ts -> features/orders-sync/repositories/OfflineOrderRepository.ts`
- 2-file cycle: `features/returns/repositories/InstoreApiReturnRepository.ts -> features/returns/repositories/ReturnRepository.ts -> features/returns/repositories/InstoreApiReturnRepository.ts`
- 2-file cycle: `features/returns/repositories/OfflineReturnRepository.ts -> features/returns/repositories/ReturnRepository.ts -> features/returns/repositories/OfflineReturnRepository.ts`
- 3-file cycle: `features/platform-clients/services/clients/instoreapi/InstoreApiClient.ts -> features/returns/repositories/ReturnRepository.ts -> features/returns/repositories/InstoreApiReturnRepository.ts -> features/platform-clients/services/clients/instoreapi/InstoreApiClient.ts`
- 3-file cycle: `features/multi-register/services/offline/PendingOrderStore.ts -> features/orders-sync/repositories/OrderItemRepository.ts -> features/orders-sync/repositories/InstoreApiOrderItemRepository.ts -> features/multi-register/services/offline/PendingOrderStore.ts`
- 3-file cycle: `features/orders-sync/repositories/InstoreApiOrderItemRepository.ts -> features/platform-clients/services/clients/instoreapi/InstoreApiClient.ts -> features/orders-sync/repositories/OrderItemRepository.ts -> features/orders-sync/repositories/InstoreApiOrderItemRepository.ts`

## Communities (238 total, 70 thin omitted)

### Community 0 - "Community 0"

Cohesion: 0.03
Nodes (163): styles, Service, styles, styles, BiometricAuthFormProps, CardSwipeAuthFormProps, loginScreenStyles, styles (+155 more)

### Community 1 - "Community 1"

Cohesion: 0.03
Nodes (99): ProductWithConfig, flattenProducts(), PickedProductVariant, ProductVariantPickerModal(), PurchaseOrderDetailView(), PurchaseOrderDetailViewProps, POFormLine, POFormState (+91 more)

### Community 2 - "Community 2"

Cohesion: 0.05
Nodes (43): CustomerSearchModalProps, styles, useCustomerSearch(), UseCustomerSearchResult, CustomerServiceFactory, customerServiceFactory, CustomerSearchOptions, CustomerSearchResult (+35 more)

### Community 3 - "Community 3"

Cohesion: 0.04
Nodes (56): toPricingLine(), toPricingSnapshot(), applyTaxQuote(), QuotedTotals, handlePrintReceipt(), InventoryReportingService, handleConfirm(), itemEffectiveTotal() (+48 more)

### Community 4 - "Community 4"

Cohesion: 0.05
Nodes (25): getPlatformCredentials(), RefundHistoryListProps, useRefund(), ExchangeAuthorization, BaseRefundService, BigCommerceRefundService, MagentoRefundService, offlineRefundService (+17 more)

### Community 5 - "Community 5"

Cohesion: 0.04
Nodes (27): RFC-1918, AuthStrategy, BaseApiClient, BaseApiClientConfig, BigCommerceConfig, CommercefullConfig, MagentoApiClient, MagentoConfig (+19 more)

### Community 6 - "Community 6"

Cohesion: 0.05
Nodes (61): MainTabScreenProps, useProductsForDisplay(), BarcodeLabelProductRow(), BarcodeLabelProductRowProps, createStyles(), ProductSelection, createStyles(), InventoryFilterTabs() (+53 more)

### Community 7 - "Community 7"

Cohesion: 0.06
Nodes (54): ADR-0004, swapLineVariant(), SwappableLine, SwapTarget, salespersonService, LineSwapModalProps, BasketActionsContextType, BasketRepository (+46 more)

### Community 8 - "Community 8"

Cohesion: 0.05
Nodes (64): BiometricAuthForm(), CardSwipeAuthForm(), ManagerApprovalModal(), PasswordAuthForm(), PinAuthForm(), PinAuthFormProps, PinDisplay(), PinKeypad() (+56 more)

### Community 9 - "Community 9"

Cohesion: 0.05
Nodes (52): BasketServiceDeps, KINDS, PromotionEditorModal(), edit(), save(), startNew(), PromotionEditorModalProps, Service (+44 more)

### Community 10 - "Community 10"

Cohesion: 0.04
Nodes (12): SearchResultsProps, ProductResultItemProps, BaseSearchService, BigCommerceSearchService, MagentoSearchService, ShopifySearchService, SyliusSearchService, WixSearchService (+4 more)

### Community 11 - "Community 11"

Cohesion: 0.05
Nodes (41): RECEIPT_TITLES, ReceiptLayout, receiptLayout(), ReceiptTitle, AbstractPrinterService, ESC_POS_COMMANDS, stringToBytes(), CITIZEN_COMMANDS (+33 more)

### Community 12 - "Community 12"

Cohesion: 0.05
Nodes (14): BluetoothScannerService, CameraScannerMockService, QRHardwareScannerMockService, USBScannerMockService, ScannerDriverType, ScannerServiceInterface, BLE_SCANNER_PRESETS, BleScannerPreset (+6 more)

### Community 13 - "Community 13"

Cohesion: 0.05
Nodes (28): DEFAULTS, InstoreApiConfig, InstoreApiMode, InstoreApiSettings, settingsStore, ADR-0018, DiscoveredServer, instoreApiDiscovery (+20 more)

### Community 14 - "Community 14"

Cohesion: 0.09
Nodes (57): FinanceOpsReportTab(), fmt(), styles, InventoryReportTab(), fmt(), styles, ProductsReportTab(), fmt() (+49 more)

### Community 15 - "Community 15"

Cohesion: 0.04
Nodes (66): dependencies, card-react-native@1.0.9, eventemitter3@5.0.4, expo-build-properties@^58.0.12, expo-camera@~58.0.14, expo-file-system@~58.0.14, expo-font@~58.0.12, expo-image@~58.0.18 (+58 more)

### Community 16 - "Community 16"

Cohesion: 0.06
Nodes (54): FloatingSaveBar(), SettingsHeader(), SettingsHeaderProps, settingsScreenStyles, SettingsSideNav(), SettingsSideNavProps, SettingsTabBar(), SettingsTabBarProps (+46 more)

### Community 17 - "Community 17"

Cohesion: 0.06
Nodes (43): MainTabNavigatorProps, CapabilityFeatureKey, ComposedMenuItem, composeMoreMenu(), MENU_ORDER, MORE_MENU_DEFINITIONS, MoreMenuComposerInput, MoreMenuKey (+35 more)

### Community 18 - "Community 18"

Cohesion: 0.06
Nodes (15): AlterationModalProps, BasketStateContextType, BasketServiceFactory, ServiceContainer, isGiftCardProductId(), basketDiscountTotal(), CheckoutService, CheckoutServiceInterface (+7 more)

### Community 20 - "Community 20"

Cohesion: 0.05
Nodes (23): CreatePOInput, OpenPORow, POItemInput, POStatus, ProductInventoryConfigRow, ProductSpendRow, PurchaseSummary, ReceivedVsOrderedRow (+15 more)

### Community 21 - "Community 21"

Cohesion: 0.05
Nodes (25): HeldSalesModalProps, LayawayModalProps, SalespersonPickerProps, HeldSaleRepository, heldSaleRepository, HeldSaleRow, HeldSaleStatus, LayawayPaymentRow (+17 more)

### Community 22 - "Community 22"

Cohesion: 0.06
Nodes (19): isStoreApiUnavailable(), PENDING_UPLOAD, PendingOpKind, PendingOpRow, pendingOrderStore, InstoreApiOrderRepository, CreateOrderItemInput, orderItemRepository (+11 more)

### Community 23 - "Community 23"

Cohesion: 0.08
Nodes (44): BasketBlocker, BlockerCode, BasketLineItemProps, BasketActionsContext, BasketActionsProvider(), BasketProduct, useBasketActions(), BasketItem (+36 more)

### Community 24 - "Community 24"

Cohesion: 0.05
Nodes (17): ApprovalLogRow, PermissionOverride, PermissionOverrideRow, PermissionRepository, permissionRepository, PermissionSetRow, UserPermissionSetRow, ApprovalResult (+9 more)

### Community 25 - "Community 25"

Cohesion: 0.08
Nodes (13): useStoreApiHealth(), InstoreApiPaymentConfig, TAP_TO_PAY_PROVIDERS, usePayment(), ADR-0015, PaymentService, paymentService, PaymentServiceFactory (+5 more)

### Community 26 - "Community 26"

Cohesion: 0.06
Nodes (41): cancelPayment(), collectPayment(), connectReader(), disconnectReader(), discoverReaders(), https, initPayment(), discoverPrinters() (+33 more)

### Community 27 - "Community 27"

Cohesion: 0.06
Nodes (43): popBackEntry(), BarcodeLabelScreen, CustomerProfileScreen, CustomersScreen, ExchangeScreen, InventoryCountScreen, LazyFallback(), MoreMenuScreen() (+35 more)

### Community 28 - "Community 28"

Cohesion: 0.09
Nodes (27): InventoryAdjustmentMeta, InventoryUpdateResult, BaseInventoryService, BigCommerceInventoryService, BigCommerceProductInventory, BigCommerceProductInventoryResponse, BigCommerceVariantInventory, instoreApiInventoryService (+19 more)

### Community 29 - "Community 29"

Cohesion: 0.08
Nodes (46): FinanceOpsReportTabProps, InventoryReportTabProps, ProductsReportTabProps, PurchasingReportTabProps, SalesReportTabProps, useReporting(), UseReportingResult, fetchUnitCostFallbackMap() (+38 more)

### Community 30 - "Community 30"

Cohesion: 0.12
Nodes (5): Basket, BasketService, BasketServiceInterface, PricingResult, validateManualDiscount()

### Community 31 - "Community 31"

Cohesion: 0.05
Nodes (4): LoyaltyRepository, ProcurementRepository, formatDebitNoteSequence(), generateUUID()

### Community 32 - "Community 32"

Cohesion: 0.09
Nodes (7): UseOfflineProductsReturn, BaseProductService, BigCommerceProductService, CommercefullProductService, ShopifyProductService, Product, ProductCardProps

### Community 33 - "Community 33"

Cohesion: 0.05
Nodes (28): CreateProductVariantInput, ProductVariantRepository, productVariantRepository, ProductVariantRow, UpsertVariantOptions, QuickAdjustmentSubmission, CategoryValuationRow, inventoryReportingService (+20 more)

### Community 34 - "Community 34"

Cohesion: 0.07
Nodes (33): PrinterDiscoveryModal(), handleTestConnection(), renderPrinterItem(), styles, AmountRefundForm(), AmountRefundFormProps, ExchangeReturnItemsStepProps, ReturnableItem (+25 more)

### Community 35 - "Community 35"

Cohesion: 0.08
Nodes (27): ADR-0015, PaymentIntentClient, paymentIntentClient, ADR-0015, ACTIVE_STATES, CancelPaymentInput, CancelPaymentResult, InitiatePaymentInput (+19 more)

### Community 36 - "Community 36"

Cohesion: 0.21
Nodes (13): getLocalProductService(), instoreApiProductService, offlineProductService, PlatformConfigRequirements, PlatformProductConfig, ProductQueryOptions, ProductResult, SyncResult (+5 more)

### Community 37 - "Community 37"

Cohesion: 0.11
Nodes (41): loadPurchasingReportData(), buildCostLookup(), buildFinanceOpsReport(), buildShiftsReport(), computeDiscountsReport(), computeProfitReport(), computeReturnsAndExchangesReport(), computeTaxBreakdown() (+33 more)

### Community 38 - "Community 38"

Cohesion: 0.08
Nodes (36): AuthNavigator(), Stack, BackStackEntry, isSameEntry(), pushBackEntry(), stack, InventoryScreen, LazyFallback() (+28 more)

### Community 39 - "Community 39"

Cohesion: 0.10
Nodes (35): AdyenSettings, DEFAULT_PAYMENT_SETTINGS, InstoreApiSettings, PaymentSettings, SquareSettings, StripeNfcSettings, StripeSettings, TapPaymentsSettings (+27 more)

### Community 40 - "Community 40"

Cohesion: 0.04
Nodes (45): devDependencies, @babel/core@^7.29.7, @commitlint/cli@^21.2.4, @commitlint/config-conventional@^21.2.4, concurrently@^10.0.7, electron-builder@^26.18.0, eslint@10.15.0, expo-atlas@^0.5.0 (+37 more)

### Community 41 - "Community 41"

Cohesion: 0.09
Nodes (10): CustomerDisplayServiceFactory, CustomerDisplaySettings, DEFAULT_DISPLAY_SETTINGS, DisplayType, CustomerDisplayServiceInterface, CustomerDisplayState, DisplayConnectionConfig, DisplayDriverType (+2 more)

### Community 42 - "Community 42"

Cohesion: 0.08
Nodes (34): AlterationModal(), create(), move(), NEXT, Service, styles, SizeColorGrid(), SizeColorGridProps (+26 more)

### Community 43 - "Community 43"

Cohesion: 0.07
Nodes (8): InstoreApiReturnRepository, OfflineReturnRepository, CreateReturnInput, RefundStatus, ReturnRepository, returnRepository, ReturnRow, ReturnValidationContext

### Community 44 - "Community 44"

Cohesion: 0.15
Nodes (13): getUserRepository(), AuthAttemptLimiter, AUTH_METHOD_INFO, AuthMethodInfo, AuthResult, OFFLINE_AUTH_METHODS, ONLINE_AUTH_METHODS, PasswordAuthProvider (+5 more)

### Community 45 - "Community 45"

Cohesion: 0.07
Nodes (11): phoneCustomerKey(), OfflineOrderRepository, OrderRow, phonesMatch(), parseSaleQuery(), SaleQuery, toValidIsoDate(), findSales() (+3 more)

### Community 46 - "Community 46"

Cohesion: 0.10
Nodes (10): getLoyaltyRepository(), getStoreCreditRepository(), StoreCreditService, storeCreditService, ADR-0006, DEFAULT_CONFIG, LoyaltyConfig, LoyaltyService (+2 more)

### Community 47 - "Community 47"

Cohesion: 0.12
Nodes (22): instoreApiConfig, useOrderHistory(), UseOrderHistoryReturn, useOrders(), deleteOrder(), getItemCounts(), mapRow(), SyncQueueOrder (+14 more)

### Community 48 - "Community 48"

Cohesion: 0.09
Nodes (12): daysSinceSale(), DEFAULT_RETURN_WINDOW_DAYS, describePolicyBlocks(), evaluateReturnPolicy(), isWithinReturnWindow(), PolicyBlockedLine, PolicyLine, resolveReturnWindowDays() (+4 more)

### Community 49 - "Community 49"

Cohesion: 0.09
Nodes (27): useManagerApproval(), useCashDrawerStatus(), getDeferredFeatures(), getLocalCategoryService(), getLocalProductService(), OnboardingPhase, OnboardingScreen(), completeOnboarding() (+19 more)

### Community 50 - "Community 50"

Cohesion: 0.06
Nodes (12): DEFAULT_SCANNER_SETTINGS, ScannerSettings, useScannerSettings(), CameraScannerService, BluetoothScannerMockService, ScannerServiceFactory, SCANNER_TYPE_OPTIONS, ScannerSetupStep() (+4 more)

### Community 51 - "Community 51"

Cohesion: 0.10
Nodes (35): buildReportPdfHtml(), escapeHtml(), parseCsvRows(), PdfDeliveryResult, PdfReportOptions, RFC-4180, WebDocumentLike, WebUrlLike (+27 more)

### Community 52 - "Community 52"

Cohesion: 0.10
Nodes (23): handleAddSplitLine(), GIFT_CARD_PRODUCT_PREFIX, GIFT_CARD_PROPERTY, giftCardErrorKey(), isGiftCardSaleLine(), loadPaymentVoider(), useCheckout(), CardVoider (+15 more)

### Community 53 - "Community 53"

Cohesion: 0.08
Nodes (7): CommercefullSyncService, CommercefullWebhookEvent, CommercefullWebhookReceiver, WebhookDeliveryClaim, WebhookDeliveryRepository, WebhookDeliveryRow, WebhookDeliveryStore

### Community 54 - "Community 54"

Cohesion: 0.09
Nodes (18): RFC-2898, assertValidRole(), rowToUser(), UserRepository, bytesToHex(), hashPin(), hexToBytes(), hmacSha256() (+10 more)

### Community 55 - "Community 55"

Cohesion: 0.06
Nodes (19): AuthContext, AuthContextType, AuthUser, useAuthContext(), useCustomerProfile(), CustomerProfileScreen(), InventoryCountScreen(), VendorReturnsScreen() (+11 more)

### Community 56 - "Community 56"

Cohesion: 0.09
Nodes (16): UseCheckoutOptions, ServiceConfigBridge, TokenInitializer, ProductVariantPickerModalProps, ProcessReturnInput, PlatformRadioGroupProps, ECommercePlatform, BIGCOMMERCE (+8 more)

### Community 57 - "Community 57"

Cohesion: 0.08
Nodes (6): PrinterDiscoveryModalProps, PrinterScreen(), MobilePrinterDiscovery, mobilePrinterDiscovery, PrinterServiceFactory, PrinterConfig

### Community 58 - "Community 58"

Cohesion: 0.08
Nodes (23): HeldSalesModal(), resume(), LayawayModal(), cancel(), complete(), create(), fail(), takePayment() (+15 more)

### Community 59 - "Community 59"

Cohesion: 0.09
Nodes (17): COUNTED_STATUSES, InsightItem, InsightOrder, PurchaseInsights, sizeFromOptionSummary(), summarizePurchases(), CustomerProfileData, LocalCustomer (+9 more)

### Community 60 - "Community 60"

Cohesion: 0.11
Nodes (11): TokenService, TokenServiceFactory, TokenInfo, TokenProviderFunction, TokenServiceInterface, TokenType, ACCESS, API_KEY (+3 more)

### Community 61 - "Community 61"

Cohesion: 0.09
Nodes (22): App(), AppContent(), AppToast(), DataContext, DataProvider(), styles, AuthProvider(), BasketStateProvider() (+14 more)

### Community 62 - "Community 62"

Cohesion: 0.10
Nodes (14): AuthMethodSwitcher(), AuthMethodSwitcherProps, LoginScreen(), LoginScreenProps, authConfig, AuthConfigService, KEYS, ALL_AUTH_METHODS (+6 more)

### Community 63 - "Community 63"

Cohesion: 0.07
Nodes (5): AuthMethodProvider, AuthService, MagstripeAuthProvider, PlatformAuthProvider, RfidNfcAuthProvider

### Community 64 - "Community 64"

Cohesion: 0.10
Nodes (24): BasketBar, getBasketServiceSync(), getServiceContainer(), ProductGrid, SearchResults, InterruptionBanner(), InterruptionType, CheckoutContext (+16 more)

### Community 65 - "Community 65"

Cohesion: 0.11
Nodes (6): defaultLoad(), BigCommerceSyncService, ShopifySyncService, WooCommerceSyncService, SyncError, SyncOptions

### Community 66 - "Community 66"

Cohesion: 0.13
Nodes (16): AuthNavigatorProps, UserManagementAction, useUsers(), UseUsersReturn, assertValidRole(), InstoreApiUserRepository, toUser(), VALID_ROLES (+8 more)

### Community 67 - "Community 67"

Cohesion: 0.08
Nodes (20): useHardwareStatus(), HardwareStatusScreen(), styles, CashDrawerSettingsTab(), DrawerSettings, styles, CustomerDisplaySettingsTab(), styles (+12 more)

### Community 68 - "Community 68"

Cohesion: 0.09
Nodes (7): InstoreApiPaymentService, isTerminalState(), PaymentResultCardProps, StripeNfcPaymentTerminalProps, PaymentTerminalScreenProps, PaymentResponse, SquareService

### Community 69 - "Community 69"

Cohesion: 0.10
Nodes (3): OrderServiceFactory, OrderServiceInterface, PrestaShopOrderService

### Community 70 - "Community 70"

Cohesion: 0.11
Nodes (14): offlineSyncService, PrestaShopSyncService, SyncDirection, BIDIRECTIONAL, ECOMMERCE_TO_POS, POS_TO_ECOMMERCE, SyncEntityType, ALL (+6 more)

### Community 71 - "Community 71"

Cohesion: 0.11
Nodes (19): CommonError, ImplComponent, loadBridgeImpl(), logger, Reader, StripeTerminalBridgeActions, StripeTerminalBridgeContext, StripeTerminalBridgeState (+11 more)

### Community 72 - "Community 72"

Cohesion: 0.07
Nodes (3): BrowserSecretsService, MemorySecretsService, SecretsServiceInterface

### Community 73 - "Community 73"

Cohesion: 0.06
Nodes (31): backgroundColor, backgroundImage, foregroundImage, adaptiveIcon, package, permissions, expo, android (+23 more)

### Community 75 - "Community 75"

Cohesion: 0.10
Nodes (7): InstoreApiLoyaltyRepository, instoreApiLoyaltyRepository, LoyaltyAccountRow, LoyaltyLedger, loyaltyRepository, LoyaltyTransactionRow, LoyaltyTransactionType

### Community 76 - "Community 76"

Cohesion: 0.06
Nodes (32): SecretKeys, ADYEN_API_KEY, ADYEN_CLIENT_KEY, BIGCOMMERCE_ACCESS_TOKEN, BIGCOMMERCE_CLIENT_ID, BIGCOMMERCE_STORE_HASH, COMMERCEFULL_API_KEY, COMMERCEFULL_API_SECRET (+24 more)

### Community 77 - "Community 77"

Cohesion: 0.12
Nodes (3): PrestaShopProductService, ProductServiceFactory, ProductServiceInterface

### Community 78 - "Community 78"

Cohesion: 0.12
Nodes (28): CheckoutModal(), CheckoutModalProps, defaultMethodFromConfig(), ModalStep, PaymentMethod, PaymentSelection, MethodEntry, MethodSelectStepProps (+20 more)

### Community 79 - "Community 79"

Cohesion: 0.14
Nodes (11): HardwareServices, HardwareStatus, HardwareStatusScreenProps, CashDrawerServiceFactory, CashDrawerServiceInterface, DrawerDriverType, ElectronDrawerDriver, NoOpDrawerDriver (+3 more)

### Community 80 - "Community 80"

Cohesion: 0.14
Nodes (6): ReportingService, ReportFilters, buildExchangeOrderIdSet(), computeByDay(), computeByHour(), computeByRegister()

### Community 81 - "Community 81"

Cohesion: 0.13
Nodes (20): PinChangeModal(), PinChangeModalProps, PinEntryStep, UserCard(), UserCardProps, UserFormModal(), UserFormModalProps, userSettingsStyles (+12 more)

### Community 82 - "Community 82"

Cohesion: 0.11
Nodes (14): react-native-logs@5.6.0, react-native-logs, LogEntry, LogLevel, DEBUG, ERROR, INFO, WARN (+6 more)

### Community 83 - "Community 83"

Cohesion: 0.11
Nodes (20): handleLogin(), COMMERCEFULL_API_VERSION, SHOPIFY_API_VERSION, EcommerceSettingsStorage, store, settingsStore, stripeNfcApiKeyStore, LEGACY_SECRET_KEYS (+12 more)

### Community 84 - "Community 84"

Cohesion: 0.15
Nodes (15): FiscalTransmissionRow, escapeXml(), getFiscalAuthorityCredentials(), stores, FiscalTransmissionDrainer, fiscalTransmissionDrainer, AeatVerifactuTransport, assertAccepted() (+7 more)

### Community 85 - "Community 85"

Cohesion: 0.09
Nodes (9): InventoryCountItemRow, InventoryCountRow, procurementRepository, CountItemInput, CountVarianceSummary, FinaliseResult, InventoryCountService, inventoryCountService (+1 more)

### Community 86 - "Community 86"

Cohesion: 0.07
Nodes (29): runs-on, steps, default, description, options, required, type, YARN_CACHE_FOLDER (+21 more)

### Community 87 - "Community 87"

Cohesion: 0.09
Nodes (5): KEYS, logger, serverDataCache, POSConfigService, KeyValueRepository

### Community 88 - "Community 88"

Cohesion: 0.10
Nodes (10): CARD_READER_VENDORS, cardReaderDetection, DetectedCardReader, ElectronPrinterService, ElectronSecretsService, ElectronAPI, ElectronWindow, getAppVersion() (+2 more)

### Community 89 - "Community 89"

Cohesion: 0.16
Nodes (4): FiscalAuthorityOutcome, FiscalRecord, OfflineFiscalService, mapFiscalRecord()

### Community 90 - "Community 90"

Cohesion: 0.15
Nodes (19): useReceiptConfig(), UseReceiptConfigReturn, ReceiptConfig, PrinterModelSection(), PrinterModelSectionProps, ReceiptFooter, ReceiptFooterForm(), ReceiptFooterFormProps (+11 more)

### Community 91 - "Community 91"

Cohesion: 0.09
Nodes (8): CommercefullInventoryItemRecord, CommercefullInventoryListResponse, CommercefullInventoryLookupResponse, CommercefullInventoryService, PlatformInventoryConfig, PrestaShopInventoryService, SyliusInventoryService, WixInventoryService

### Community 92 - "Community 92"

Cohesion: 0.13
Nodes (8): InventoryUpdate, pendingInventoryStore, PendingInventoryUpdate, CompositeInventoryService, PlatformInventoryServiceInterface, RetryingInventoryService, CountMovementUpdate, MovementAwareInventoryUpdate

### Community 94 - "Community 94"

Cohesion: 0.07
Nodes (28): CI, YARN_ENABLE_GLOBAL_CACHE, release_type, jobs, release, name, on, workflow_dispatch (+20 more)

### Community 95 - "Community 95"

Cohesion: 0.12
Nodes (5): DataContextType, Category, BigCommerceCategoryService, CompositeCategoryService, PlatformCategoryServiceInterface

### Community 96 - "Community 96"

Cohesion: 0.11
Nodes (21): PRODUCT_UPDATE_COLUMNS, ReturnPolicyRepository, returnPolicyRepository, expo-sqlite@~58.0.18, expo-sqlite, applySafetyPragmas(), db, getDbPromise() (+13 more)

### Community 97 - "Community 97"

Cohesion: 0.08
Nodes (21): expo-localization@~58.0.5, i18next@27.2.2, react-i18next@18.0.3, expo-localization, i18next, react-i18next, isRTL(), applyLanguageDirection() (+13 more)

### Community 98 - "Community 98"

Cohesion: 0.09
Nodes (9): PaymentProviderStep(), handleNextPress(), validateSettings(), PaymentProviderStepProps, PROVIDER_LABELS, ProviderSettingKey, styles, usePaymentSettings() (+1 more)

### Community 99 - "Community 99"

Cohesion: 0.12
Nodes (9): CreateTaxProfileInput, TaxProfileRepository, taxProfileRepository, TaxProfileRow, UpdateTaxProfileInput, resolveOfflineTaxRate(), logger, TaxProfileService (+1 more)

### Community 100 - "Community 100"

Cohesion: 0.07
Nodes (26): EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK, YARN_CACHE_FOLDER, YARN_ENABLE_GLOBAL_CACHE, jobs, test-lint-build, os, name, on (+18 more)

### Community 101 - "Community 101"

Cohesion: 0.07
Nodes (27): scripts, android, depnedency:check, desktop, desktop:build, desktop:build-linux, desktop:build-mac, desktop:build-win (+19 more)

### Community 102 - "Community 102"

Cohesion: 0.08
Nodes (6): Category, CATEGORY_UPDATE_COLUMNS, CategoryRepository, ProductRepository, buildUpdateAssignments(), SqlValue

### Community 103 - "Community 103"

Cohesion: 0.17
Nodes (7): BasePlatformSyncService, WebhookEventListener, PlatformSyncConfig, PlatformSyncConfigRequirements, PlatformSyncServiceInterface, ShopifyShopResponse, SyncOperationResult

### Community 104 - "Community 104"

Cohesion: 0.13
Nodes (18): NOTE_PATTERNS, RedemptionKind, RedemptionRef, redemptionRef(), CardChargeToReview, isCardCharge(), OPEN_TILL_STATUSES, parseLines() (+10 more)

### Community 105 - "Community 105"

Cohesion: 0.13
Nodes (8): InstoreApiStoreCreditRepository, instoreApiStoreCreditRepository, StoreCreditLedger, StoreCreditEntryRow, StoreCreditEntryType, StoreCreditRepository, storeCreditRepository, ADR-0006

### Community 107 - "Community 107"

Cohesion: 0.12
Nodes (3): ElectronScannerService, USBScannerService, HidBurstDetector

### Community 108 - "Community 108"

Cohesion: 0.33
Nodes (11): noteHasReference(), noteWithReference(), ORDER_REFERENCE_PREFIX, orderReferenceMarker(), Address, Discount, OrderLineItem, TaxQuote (+3 more)

### Community 109 - "Community 109"

Cohesion: 0.20
Nodes (3): CompositeSyncService, SyncServiceFactory, SyncServiceInterface

### Community 110 - "Community 110"

Cohesion: 0.21
Nodes (3): BaseCategoryService, PlatformCategoryConfig, PlatformConfigRequirements

### Community 111 - "Community 111"

Cohesion: 0.20
Nodes (13): EsVerifactuAdapter, amount(), buildAltaXml(), buildAnulacionXml(), buildVerifactuQrUrl(), computeHuella(), VerifactuAltaPayload, VerifactuContext (+5 more)

### Community 112 - "Community 112"

Cohesion: 0.13
Nodes (18): DEFAULT_PRINTER_SETTINGS, PrinterSettings, usePrinterSettings(), PrinterConnectionType, PrinterConnectionType, BLUETOOTH, NETWORK, USB (+10 more)

### Community 113 - "Community 113"

Cohesion: 0.16
Nodes (3): Order, BigCommerceOrderService, PlatformOrderServiceInterface

### Community 114 - "Community 114"

Cohesion: 0.13
Nodes (10): backgroundSyncService, ToastProps, NotificationContext, NotificationContextType, NotificationProviderProps, NotificationListener, NotificationService, notificationService (+2 more)

### Community 115 - "Community 115"

Cohesion: 0.14
Nodes (9): AlterationRepository, alterationRepository, AlterationRow, AlterationStatus, Alteration, AlterationService, alterationService, CreateAlterationInput (+1 more)

### Community 117 - "Community 117"

Cohesion: 0.14
Nodes (16): OfflineCategoryCard(), OfflineCategoryCardProps, offlineSetupStyles, OfflineStoreDetailsSectionProps, DEFAULT_CONFIG, OfflineCategory, OfflineProduct, OfflineSetupStepProps (+8 more)

### Community 118 - "Community 118"

Cohesion: 0.13
Nodes (9): TapPaymentsService, codeFromSymbol(), getStoreCurrency(), getStoreCurrencyCode(), normalizeValidCode(), resolveStoreCurrency(), StoreCurrency, CurrencyInfo (+1 more)

### Community 119 - "Community 119"

Cohesion: 0.19
Nodes (20): PRESETS, ReportControls(), handleApplyCustom(), ReportControlsProps, styles, TABS, weightSemiBold, addLocalDays() (+12 more)

### Community 120 - "Community 120"

Cohesion: 0.09
Nodes (22): build, appId, directories, electronFuses, extends, extraMetadata, extraResources, files (+14 more)

### Community 121 - "Community 121"

Cohesion: 0.17
Nodes (14): VariantPickerProps, toDisplayProduct(), ProductImage, getDefaultVariant(), UnifiedProductImage, UnifiedProductOption, UnifiedProductResult, UnifiedProductStatus (+6 more)

### Community 122 - "Community 122"

Cohesion: 0.18
Nodes (15): ProductOption, ProductFormModal(), ProductFormModalProps, productManagementStyles, ProductManagementTab(), handleAddProduct(), handleSaveProduct(), resetForm() (+7 more)

### Community 123 - "Community 123"

Cohesion: 0.16
Nodes (8): getFiscalService(), DailyReportData, DailyReportService, dailyReportService, ShiftData, ReportModalProps, UseDailyReportReturn, InstoreApiShift

### Community 124 - "Community 124"

Cohesion: 0.18
Nodes (4): InventoryResult, InstoreApiInventoryService, OfflineInventoryService, toStockItem()

### Community 126 - "Community 126"

Cohesion: 0.16
Nodes (8): logger, OnboardingContext, OnboardingContextType, DEFAULT_PROGRESS, SetupPhases, SetupProgress, SetupProgressService, setupProgressService

### Community 127 - "Community 127"

Cohesion: 0.21
Nodes (18): useCategoryNavigation(), useUnifiedCategories(), UseUnifiedCategoriesReturn, UseUnifiedCategoriesState, buildCategoryTree(), sortChildren(), findCategoryInTree(), getCategoryAncestors() (+10 more)

### Community 129 - "Community 129"

Cohesion: 0.12
Nodes (6): ScannerType, BLUETOOTH, CAMERA, QR_HARDWARE, USB, ScannerSettingsService

### Community 131 - "Community 131"

Cohesion: 0.11
Nodes (18): js, prettier, prettierConfig, reactHooks, ts, tsParser, eslint-config-prettier@10.1.8, @eslint/js@10.0.1 (+10 more)

### Community 132 - "Community 132"

Cohesion: 0.32
Nodes (3): CategoryServiceFactory, CategoryServiceInterface, MagentoCategoryService

### Community 133 - "Community 133"

Cohesion: 0.19
Nodes (4): OfflineProductService, productMatchesSearch(), stripStock(), toVariantRows()

### Community 135 - "Community 135"

Cohesion: 0.30
Nodes (8): DeTseAdapter, FiscalAuthorityAdapter, UnsupportedAuthorityError, FrNf525Adapter, NullAuthorityAdapter, RecordOnlyAuthorityAdapter, FiscalJurisdiction, FiscalStatus

### Community 137 - "Community 137"

Cohesion: 0.15
Nodes (4): InstoreApiSearchService, instoreApiSearchService, OfflineSearchService, SearchResult

### Community 138 - "Community 138"

Cohesion: 0.28
Nodes (5): DISCOUNT_UPDATE_COLUMNS, DiscountRow, BaseDiscountService, DiscountValidationResult, instoreApiDiscountService

### Community 139 - "Community 139"

Cohesion: 0.16
Nodes (8): FiscalChainStateRow, fiscalRecordRepository, FiscalRecordRow, canonicalize(), sortRecursively(), FiscalRecordType, FiscalService, offlineFiscalService

### Community 141 - "Community 141"

Cohesion: 0.18
Nodes (3): DiscountServiceFactory, DiscountServiceInterface, ShopifyDiscountService

### Community 142 - "Community 142"

Cohesion: 0.24
Nodes (8): KdsConnectionConfig, KdsDriverType, KdsOrder, KdsOrderItem, KdsOrderStatus, KdsStatusUpdate, PendingKdsTicket, pendingKdsTicketStore

### Community 145 - "Community 145"

Cohesion: 0.18
Nodes (4): itemRowToInput(), orderRowToInput(), PendingOrderStore, MAX_SYNC_RETRIES()

### Community 147 - "Community 147"

Cohesion: 0.23
Nodes (15): buildFinanceOpsTabCsv(), buildInventoryTabCsv(), buildOrdersCsv(), buildProductsTabCsv(), buildPurchasingTabCsv(), buildSalesTabCsv(), CsvDeliveryResult, WebAnchorElement (+7 more)

### Community 148 - "Community 148"

Cohesion: 0.20
Nodes (12): receiptDetailLines(), ReceiptDetailSource, ReceiptTemplate(), ReceiptTemplateProps, styles, ReceiptDiscountDetail, receiptDiscountDetails(), receiptDiscountLines() (+4 more)

### Community 149 - "Community 149"

Cohesion: 0.15
Nodes (5): getLocalCategoryService(), UseOfflineCategoriesReturn, InstoreApiCategoryService, instoreApiCategoryService, offlineCategoryService

### Community 150 - "Community 150"

Cohesion: 0.23
Nodes (15): BigCommerceCategory, generateCategoryId(), GenericCategory, MagentoCategory, mapBigCommerceCategory(), mapGenericCategory(), mapMagentoCategory(), mapPrestaShopCategory() (+7 more)

### Community 151 - "Community 151"

Cohesion: 0.20
Nodes (11): DEFAULT_KDS_SETTINGS, kdsServiceFactory, KdsSettings, KdsType, KDS_VENDOR_PRESETS, KdsEndpoints, KdsVendorPreset, KdsVendorType (+3 more)

### Community 153 - "Community 153"

Cohesion: 0.21
Nodes (5): delay(), mockId(), MockPaymentService, randomCardBrand(), randomLast4()

### Community 154 - "Community 154"

Cohesion: 0.17
Nodes (6): isExpoGo(), isMockMode(), ADR-0015, StripeApiClient, isDevelopmentRuntime(), isMockFlagEnabled()

### Community 156 - "Community 156"

Cohesion: 0.31
Nodes (11): CategoryContext, CategoryContextType, CategoryProvider(), CategorySelectionState, effectiveCategoryId(), EMPTY_SELECTION, getSubRow(), goUp() (+3 more)

### Community 164 - "Community 164"

Cohesion: 0.32
Nodes (12): ECommerceSettings, PlatformCredentialFields(), PlatformCredentialFieldsProps, API_KEY_FIELD, buildApiKeyUpdate(), buildNestedUpdate(), buildStoreUrlUpdate(), isPlatformKey() (+4 more)

### Community 165 - "Community 165"

Cohesion: 0.31
Nodes (11): useUnifiedProducts(), UseUnifiedProductsReturn, UseUnifiedProductsState, mapToUnifiedProducts(), toProductSummary(), UnifiedProduct, UnifiedProductQueryOptions, UnifiedProductSummary (+3 more)

### Community 167 - "Community 167"

Cohesion: 0.27
Nodes (4): getFiscalAuthorityAdapter(), ChainVerification, ShiftFiscalSummary, InstoreApiFiscalService

### Community 168 - "Community 168"

Cohesion: 0.19
Nodes (8): DEFAULT_SETTINGS, ScannerSettings, ScannerType, toFactoryType(), useScanner(), discoverDevices(), handleExternalScan(), testConnection()

### Community 171 - "Community 171"

Cohesion: 0.27
Nodes (12): PlatformConfigurationStep(), handleComplete(), renderBigCommerceForm(), renderCommercefullForm(), renderMagentoForm(), renderPrestaShopForm(), renderShopifyForm(), renderSyliusForm() (+4 more)

### Community 172 - "Community 172"

Cohesion: 0.17
Nodes (3): AdyenService, @adyen/react-native@^2.15.0, @adyen/react-native

### Community 173 - "Community 173"

Cohesion: 0.28
Nodes (3): react-native-keychain@11.0.0, react-native-keychain, KeychainSecretsService

### Community 180 - "Community 180"

Cohesion: 0.31
Nodes (10): generateCategoryId(), generateProductId(), generateVariantId(), mapImages(), mapServiceProduct(), mapToUnifiedProduct(), mapVariant(), ServiceProduct (+2 more)

### Community 186 - "Community 186"

Cohesion: 0.31
Nodes (10): CategoryManagementTab(), getSubcategories(), handleAddCategory(), handleDeleteCategory(), handleEditCategory(), handleSaveCategory(), renderCategoryCard(), renderModal() (+2 more)

### Community 191 - "Community 191"

Cohesion: 0.20
Nodes (5): @react-native-community/netinfo@12.0.1, @react-native-community/netinfo, useSyncStore, QueueManager, queueManager

### Community 192 - "Community 192"

Cohesion: 0.24
Nodes (5): addRequestToQueue(), keyValueRepositoryAdapter, QueuedRequest, SyncStoreState, QueuedApiService

### Community 195 - "Community 195"

Cohesion: 0.31
Nodes (7): getSaleStateBgColor(), getSaleStateColor(), getSaleStateInfo(), getSaleStateLabel(), getUserFacingSaleState(), SaleStateInfo, UserFacingSaleState

### Community 196 - "Community 196"

Cohesion: 0.28
Nodes (7): CustomerSearchModal(), displayName(), handleSelect(), renderCustomerItem(), PhoneQuickAdd(), submit(), isPlausiblePhone()

### Community 198 - "Community 198"

Cohesion: 0.36
Nodes (7): CategoryBar, CategoryBarInner(), rootButton(), CategoryBarProps, styles, CategoryButton, CategoryMode

### Community 200 - "Community 200"

Cohesion: 0.29
Nodes (4): OfflineStoreDetailsSection(), OfflineSetupStep(), handleComplete(), validate()

### Community 202 - "Community 202"

Cohesion: 0.39
Nodes (6): PlatformInfo, usePlatform(), DeviceSize, ResponsiveInfo, getPlatformType(), PlatformType

### Community 204 - "Community 204"

Cohesion: 0.21
Nodes (8): lint-staged, *.{js,jsx}, *.{json,md}, *.{ts,tsx}, resolutions, **/nanoid, **/plist, **/@xmldom/xmldom

### Community 205 - "Community 205"

Cohesion: 0.25
Nodes (6): RecoveryAction, RecoveryActionType, RecoveryModal(), RecoveryModalProps, RecoveryModalType, styles

### Community 206 - "Community 206"

Cohesion: 0.29
Nodes (5): config, { getDefaultConfig }, NATIVE_ONLY_MODULES, expo@~58.0.26, expo

### Community 211 - "Community 211"

Cohesion: 0.38
Nodes (4): PermissionSetsScreen(), canManageSets(), handleDelete(), handleSave()

### Community 212 - "Community 212"

Cohesion: 0.29
Nodes (6): expo/tsconfig.base, compilerOptions, isolatedModules, strict, types, extends

### Community 217 - "Community 217"

Cohesion: 0.47
Nodes (6): NotificationBell(), NotificationDrawer(), formatTimeAgo(), handlePress(), renderItem(), useNotifications()

### Community 218 - "Community 218"

Cohesion: 0.70
Nodes (5): SyncQueueScreen(), formatTime(), getSyncStatusColor(), getSyncStatusLabel(), renderOrderItem()

### Community 219 - "Community 219"

Cohesion: 0.50
Nodes (3): { contextBridge, ipcRenderer }, electron@^45.4.1, electron

### Community 221 - "Community 221"

Cohesion: 0.50
Nodes (3): createStyles(), StockMovementHistoryScreen(), renderMovement()

### Community 222 - "Community 222"

Cohesion: 0.50
Nodes (4): reactNativeDirectoryCheck, expo, doctor, exclude

### Community 223 - "Community 223"

Cohesion: 0.50
Nodes (4): changelog, standard-version, skip, types

## Knowledge Gaps

- **103 isolated node(s):** `ADR-0004`, `ADR-0006`, `ADR-0006`, `CONNECTION_ERROR`, `PRINTER_BUSY` (+98 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2070 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **70 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `LoggerFactory` connect `Community 2` to `Community 0`, `Community 3`, `Community 4`, `Community 5`, `Community 6`, `Community 7`, `Community 8`, `Community 137`, `Community 138`, `Community 139`, `Community 11`, `Community 12`, `Community 142`, `Community 13`, `Community 16`, `Community 17`, `Community 20`, `Community 149`, `Community 22`, `Community 151`, `Community 24`, `Community 25`, `Community 153`, `Community 154`, `Community 28`, `Community 29`, `Community 33`, `Community 35`, `Community 36`, `Community 37`, `Community 41`, `Community 46`, `Community 175`, `Community 49`, `Community 50`, `Community 53`, `Community 183`, `Community 56`, `Community 57`, `Community 59`, `Community 60`, `Community 62`, `Community 191`, `Community 192`, `Community 193`, `Community 70`, `Community 71`, `Community 74`, `Community 79`, `Community 82`, `Community 83`, `Community 84`, `Community 85`, `Community 87`, `Community 88`, `Community 91`, `Community 92`, `Community 96`, `Community 97`, `Community 99`, `Community 103`, `Community 107`, `Community 108`, `Community 110`, `Community 112`, `Community 114`, `Community 123`, `Community 126`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **What connects `ADR-0004`, `ADR-0006`, `ADR-0006` to the rest of the system?**
  _103 weakly-connected nodes found - possible missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.02689156626506024 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 0` to `Community 1`, `Community 2`, `Community 4`, `Community 6`, `Community 7`, `Community 8`, `Community 9`, `Community 13`, `Community 14`, `Community 15`, `Community 16`, `Community 148`, `Community 149`, `Community 23`, `Community 24`, `Community 25`, `Community 151`, `Community 27`, `Community 156`, `Community 28`, `Community 29`, `Community 34`, `Community 36`, `Community 165`, `Community 38`, `Community 39`, `Community 168`, `Community 164`, `Community 42`, `Community 44`, `Community 46`, `Community 47`, `Community 49`, `Community 50`, `Community 51`, `Community 52`, `Community 55`, `Community 58`, `Community 59`, `Community 61`, `Community 62`, `Community 64`, `Community 66`, `Community 67`, `Community 198`, `Community 71`, `Community 202`, `Community 205`, `Community 78`, `Community 79`, `Community 81`, `Community 90`, `Community 98`, `Community 227`, `Community 112`, `Community 114`, `Community 117`, `Community 119`, `Community 122`, `Community 123`, `Community 126`, `Community 127`?**
  _High betweenness centrality (0.095) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.03202154720933712 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `Community 0` to `Community 1`, `Community 2`, `Community 6`, `Community 7`, `Community 8`, `Community 9`, `Community 14`, `Community 15`, `Community 16`, `Community 147`, `Community 148`, `Community 23`, `Community 151`, `Community 25`, `Community 27`, `Community 34`, `Community 164`, `Community 38`, `Community 39`, `Community 42`, `Community 44`, `Community 47`, `Community 49`, `Community 50`, `Community 51`, `Community 52`, `Community 183`, `Community 55`, `Community 58`, `Community 61`, `Community 62`, `Community 191`, `Community 64`, `Community 67`, `Community 198`, `Community 71`, `Community 202`, `Community 205`, `Community 81`, `Community 88`, `Community 90`, `Community 97`, `Community 98`, `Community 227`, `Community 112`, `Community 114`, `Community 117`, `Community 119`, `Community 121`, `Community 122`, `Community 126`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
