# Graph Report - NewRetail (2026-12-24)

## Corpus Check

- Large corpus: 1084 files · ~542,478 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary

- 6277 nodes · 19230 edges · 221 communities (151 shown, 70 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 330 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)

- Basket & Onboarding UI
- Auth Context & Procurement Screens
- Navigation, Basket & Catalogue UI
- Settings Screens & Theme Tokens
- Settings & Auth Components
- Shared Search Services
- Customer Services & Search
- Orders Sync Repositories & API
- Refund Services
- Checkout & Orders Sync Services
- Procurement Services & Repos
- Hardware Services
- Hardware (Services)
- Multi Register (Services)
- Inventory (Screens)
- Basket (Contexts)
- Audit, Notifications & Approvals
- Returns & Customer Profile UI
- Package Dependencies
- Catalogue & Customer Repos
- Discounts Services & Repos
- Reporting Tab Components
- Instore API Client
- More Navigator & Routes
- Platform Product Services
- Base Product Service & Offline
- Base API Client
- Printer Service Base
- Electron IPC & Bridges
- Reporting Builders & Analytics
- Browser Secrets Service
- Checkout Modal & Tender UI
- Onboarding Flow & Context
- Customer Display Factory
- Package Dev Dependencies
- Token Service
- Auth Attempt Limiter
- Daily Report & Tab Props
- Procurement Repository
- Base Inventory Service
- Catalogue (Services)
- Multi Register (Services)
- Returns (Repositories)
- Procurement (Utils)
- Hardware (Services)
- Authentication (Repositories)
- Returns (Services)
- Authentication (Components)
- Authentication (Services)
- Hardware (Services)
- Returns (Services)
- Platform Clients (Services)
- Payments (Services)
- Authentication (Repositories)
- Orders Sync (Services)
- Hardware (Services)
- Orders Sync (Services)
- Platform Clients (Services)
- Fiscal (Services)
- Shared Repositories
- App.Json
- Customers (Repositories)
- Platform Clients (Services)
- Payments (Services)
- Shared Services
- Shared Services
- Orders Sync (Components)
- Basket (Services)
- Reporting (Services)
- Hardware (Services)
- .Github
- Fiscal (Services)
- Orders Sync (Services)
- Payments (Services)
- .Github
- Shared Utils
- Authentication (Services)
- Catalogue (Services)
- Catalogue (Services)
- Catalogue (Services)
- Hardware (Utils)
- Onboarding (Screens)
- Shared Locales
- Orders Sync (Services)
- Platform Clients (Services)
- .Github
- Package.Json
- Orders Sync (Services)
- Orders Sync (Hooks)
- Payments (Services)
- Customers (Repositories)
- Hardware (Services)
- Inventory (Services)
- Multi Register (Services)
- Catalogue (Services)
- Reporting (Services)
- Orders Sync (Services)
- Platform Clients (Services)
- Basket (Services)
- Catalogue (Services)
- Catalogue (Services)
- Fiscal (Services)
- Hardware (Hooks)
- Orders Sync (Services)
- Package.Json
- Multi Register (Services)
- Catalogue (Services)
- Settings (Screens)
- Hardware (Services)
- Package.Json
- Authentication (Repositories)
- Fiscal (Repositories)
- Fiscal (Services)
- Inventory (Services)
- Shared Utils
- Catalogue (Services)
- Catalogue (Services)
- Fiscal (Services)
- Inventory (Services)
- Inventory (Services)
- Procurement (Services)
- Shared Services
- Shared Services
- Catalogue (Services)
- Inventory (Services)
- Inventory (Services)
- Multi Register (Services)
- Catalogue (Utils)
- Catalogue (Services)
- Customers (Services)
- Platform Clients (Services)
- Hardware (Services)
- Payments (Services)
- Reporting (Services)
- App
- Authentication (Repositories)
- Fiscal (Services)
- Inventory (Services)
- Multi Register (Services)
- Orders Sync (Services)
- Orders Sync (Services)
- Orders Sync (Services)
- Shared Utils
- Catalogue (Services)
- Multi Register (Services)
- Multi Register (Services)
- Orders Sync (Services)
- Orders Sync (Services)
- Settings (Utils)
- Platform Clients (Services)
- Shared Utils
- Catalogue (Repositories)
- Hardware (Services)
- Onboarding (Screens)
- Catalogue (Services)
- Hardware (Services)
- Orders Sync (Services)
- Orders Sync (Services)
- Orders Sync (Services)
- Payments (Services)
- Platform Clients (Services)
- Authentication (Services)
- Catalogue (Services)
- Catalogue (Services)
- Shared Services
- Orders Sync (Services)
- Payments (Services)
- Settings (Screens)
- Settings (Screens)
- Authentication (Services)
- Inventory (Services)
- Inventory (Services)
- Onboarding (Screens)
- Orders Sync (Services)
- Orders Sync (Services)
- Orders Sync (Services)
- Reporting (Services)
- Settings (Contexts)
- Shared Services
- Orders Sync (Services)
- Orders Sync (Services)
- Orders Sync (Services)
- Returns (Services)
- Authentication (Services)
- Customers (Services)
- Platform Clients (Services)
- Platform Clients (Services)
- Package.Json
- Metro.Config.Js
- Inventory (Services)
- Multi Register (Services)
- Onboarding (Screens)
- Platform Clients (Services)
- Platform Clients (Services)
- Platform Clients (Services)
- Settings (Screens)
- Settings (Services)
- Tsconfig.Json
- Customers (Components)
- Hardware (Services)
- Platform Clients (Services)
- Platform Clients (Services)
- Shared Components
- Shared Components
- Inventory (Services)
- Orders Sync (Screens)
- Electron
- Authentication (Services)
- Package.Json
- Package.Json
- Catalogue (Components)
- Catalogue (Services)
- Env.D.Ts
- Env.D.Ts
- Env.D.Ts
- Env.D.Ts
- Env.D.Ts
- Env.D.Ts
- Env.D.Ts

## God Nodes (most connected - your core abstractions)

1. `react` - 246 edges
2. `react-native` - 225 edges
3. `LoggerFactory` - 196 edges
4. `useTranslate()` - 194 edges
5. `ECommercePlatform` - 192 edges
6. `spacing` - 123 edges
7. `Product` - 112 edges
8. `typography` - 111 edges
9. `useTheme()` - 110 edges
10. `lightColors` - 109 edges

## Surprising Connections (you probably didn't know these)

- `AuthNavigatorProps` --references--> `User` [EXTRACTED]
  app/navigation/AuthNavigator.tsx → features/authentication/repositories/UserRepository.ts
- `ActionDefinition` --references--> `UserRole` [EXTRACTED]
  shared/utils/actionRegistry.ts → features/authentication/repositories/UserRepository.ts
- `renderItem()` --calls--> `formatMoney()` [EXTRACTED]
  features/customers/screens/CustomersScreen.tsx → shared/utils/money.ts
- `PlatformTokenWarmupResult` --references--> `ECommercePlatform` [EXTRACTED]
  features/platform-clients/services/token/TokenUtils.ts → shared/utils/platforms.ts
- `fmt()` --calls--> `roundMoney()` [EXTRACTED]
  features/procurement/utils/purchasePricing.ts → shared/utils/money.ts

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
- 3-file cycle: `features/multi-register/services/offline/PendingOrderStore.ts -> features/orders-sync/repositories/OrderItemRepository.ts -> features/orders-sync/repositories/InstoreApiOrderItemRepository.ts -> features/multi-register/services/offline/PendingOrderStore.ts`
- 3-file cycle: `features/multi-register/services/offline/PendingOrderStore.ts -> features/orders-sync/repositories/OrderRepository.ts -> features/orders-sync/repositories/InstoreApiOrderRepository.ts -> features/multi-register/services/offline/PendingOrderStore.ts`
- 3-file cycle: `features/platform-clients/services/clients/instoreapi/InstoreApiClient.ts -> features/returns/repositories/ReturnRepository.ts -> features/returns/repositories/InstoreApiReturnRepository.ts -> features/platform-clients/services/clients/instoreapi/InstoreApiClient.ts`

## Communities (221 total, 70 thin omitted)

### Community 0 - "Basket & Onboarding UI"

Cohesion: 0.03
Nodes (140): PermissionSet, BasketBlockersProps, BlockerType, styles, styles, CategoryButtonProps, styles, styles (+132 more)

### Community 1 - "Auth Context & Procurement Screens"

Cohesion: 0.03
Nodes (72): AuthContext, AuthContextType, AuthUser, useAuthContext(), ProductWithConfig, DEFAULT_ECOMMERCE_SETTINGS, useEcommerceSettings(), PurchaseOrderDetailView() (+64 more)

### Community 2 - "Navigation, Basket & Catalogue UI"

Cohesion: 0.03
Nodes (84): AuthNavigator(), AuthNavigatorProps, Stack, InventoryScreen, LazyFallback(), MainTabNavigator(), styles, Tab (+76 more)

### Community 3 - "Settings Screens & Theme Tokens"

Cohesion: 0.04
Nodes (84): FloatingSaveBar(), SettingsHeader(), SettingsHeaderProps, settingsScreenStyles, SettingsSideNav(), SettingsSideNavProps, SettingsTabBar(), SettingsTabBarProps (+76 more)

### Community 4 - "Settings & Auth Components"

Cohesion: 0.05
Nodes (71): AuthMethodSwitcher(), BiometricAuthForm(), BiometricAuthFormProps, CardSwipeAuthForm(), CardSwipeAuthFormProps, loginScreenStyles, PasswordAuthForm(), PasswordAuthFormProps (+63 more)

### Community 5 - "Shared Search Services"

Cohesion: 0.05
Nodes (19): SearchResultsProps, FilterPanelProps, ProductResultItemProps, BaseSearchService, BigCommerceSearchService, instoreApiSearchService, MagentoSearchService, offlineSearchService (+11 more)

### Community 6 - "Customer Services & Search"

Cohesion: 0.06
Nodes (33): CustomerSearchModalProps, useCustomerSearch(), UseCustomerSearchResult, CustomerServiceFactory, customerServiceFactory, CustomerSearchOptions, CustomerSearchResult, CustomerServiceInterface (+25 more)

### Community 7 - "Orders Sync Repositories & API"

Cohesion: 0.04
Nodes (24): isStoreApiUnavailable(), PENDING_UPLOAD, PendingOpKind, PendingOpRow, pendingOrderStore, storeApiHealthService, InstoreApiOrderItemRepository, InstoreApiOrderRepository (+16 more)

### Community 8 - "Refund Services"

Cohesion: 0.06
Nodes (21): getPlatformCredentials(), mapSettingsToCredentials(), RefundHistoryListProps, BaseRefundService, BigCommerceRefundService, MagentoRefundService, offlineRefundService, PlatformCredentials (+13 more)

### Community 9 - "Checkout & Orders Sync Services"

Cohesion: 0.06
Nodes (33): ADR-0004, basketRepository, BasketRow, CreateBasketInput, UpdateBasketInput, BasketItem, CheckoutContextValue, CheckoutService (+25 more)

### Community 10 - "Procurement Services & Repos"

Cohesion: 0.04
Nodes (41): TransferOrderDetailViewProps, TransferOrdersListViewProps, VendorReturnDetailViewProps, VendorReturnsListViewProps, CountStatus, CreatePOInput, CreatePurchasePaymentInput, OpenPORow (+33 more)

### Community 11 - "Hardware Services"

Cohesion: 0.05
Nodes (23): HttpKdsService, DEFAULT_KDS_SETTINGS, KdsServiceFactory, kdsServiceFactory, KdsSettings, KdsType, KdsConnectionConfig, KdsDriverType (+15 more)

### Community 12 - "Hardware (Services)"

Cohesion: 0.04
Nodes (13): DEFAULT_SETTINGS, ScannerSettings, ScannerType, BluetoothScannerService, CameraScannerService, BluetoothScannerMockService, CameraScannerMockService, QRHardwareScannerMockService (+5 more)

### Community 13 - "Multi Register (Services)"

Cohesion: 0.05
Nodes (38): App(), AppToast(), styles, DEFAULTS, InstoreApiConfig, instoreApiConfig, InstoreApiMode, InstoreApiSettings (+30 more)

### Community 14 - "Inventory (Screens)"

Cohesion: 0.05
Nodes (58): BarcodeLabelProductRow(), BarcodeLabelProductRowProps, createStyles(), ProductSelection, createStyles(), InventoryFilterTabs(), InventoryFilterTabsProps, createStyles() (+50 more)

### Community 15 - "Basket (Contexts)"

Cohesion: 0.06
Nodes (61): AppContent(), BasketBlocker, BlockerCode, BasketLineItemProps, BasketActionsContext, BasketActionsContextType, BasketActionsProvider(), BasketProduct (+53 more)

### Community 16 - "Audit, Notifications & Approvals"

Cohesion: 0.05
Nodes (37): permissionRepository, ApprovalResult, managerApprovalService, PendingApproval, PermissionService, permissionService, LoyaltyActionsRowProps, ActiveRedemption (+29 more)

### Community 17 - "Returns & Customer Profile UI"

Cohesion: 0.05
Nodes (50): useManagerApproval(), useProductsForDisplay(), useCustomerProfile(), CustomerProfileScreen(), PrinterDiscoveryModal(), handleTestConnection(), renderPrinterItem(), ReceiptPreview() (+42 more)

### Community 18 - "Package Dependencies"

Cohesion: 0.04
Nodes (74): dependencies, @adyen/react-native@^2.15.0, card-react-native@1.0.9, eventemitter3@5.0.4, expo-build-properties@^58.0.12, expo-camera@~58.0.14, expo-file-system@~58.0.14, expo-font@~58.0.12 (+66 more)

### Community 19 - "Catalogue & Customer Repos"

Cohesion: 0.04
Nodes (30): ApprovalLogRow, PermissionOverride, PermissionOverrideRow, PermissionSetRow, UserPermissionSetRow, Category, CATEGORY_UPDATE_COLUMNS, CategoryRepository (+22 more)

### Community 20 - "Discounts Services & Repos"

Cohesion: 0.07
Nodes (13): DISCOUNT_UPDATE_COLUMNS, DiscountRepository, DiscountRow, BaseDiscountService, DiscountServiceFactory, DiscountCode, DiscountServiceInterface, DiscountValidationResult (+5 more)

### Community 21 - "Reporting Tab Components"

Cohesion: 0.09
Nodes (58): FinanceOpsReportTab(), fmt(), styles, InventoryReportTab(), fmt(), styles, ProductsReportTab(), fmt() (+50 more)

### Community 22 - "Instore API Client"

Cohesion: 0.05
Nodes (3): InstoreApiClient, ApiError, RequestTimeoutError

### Community 23 - "More Navigator & Routes"

Cohesion: 0.05
Nodes (51): BarcodeLabelScreen, CustomerProfileScreen, CustomersScreen, ExchangeScreen, InventoryCountScreen, LazyFallback(), MoreMenuScreen(), MoreNavigator() (+43 more)

### Community 24 - "Platform Product Services"

Cohesion: 0.08
Nodes (11): UseOfflineProductsReturn, BigCommerceProductService, CommercefullProductService, MagentoProductService, SyliusProductService, WixProductService, Product, OfflineCatalogueAdapter (+3 more)

### Community 25 - "Base Product Service & Offline"

Cohesion: 0.12
Nodes (20): BaseProductService, instoreApiProductService, offlineProductService, PlatformConfigRequirements, PlatformProductConfig, ProductImage, ProductQueryOptions, ProductResult (+12 more)

### Community 26 - "Base API Client"

Cohesion: 0.08
Nodes (20): RFC-1918, AuthStrategy, BaseApiClient, BaseApiClientConfig, BigCommerceConfig, CommercefullConfig, MagentoConfig, PrestaShopConfig (+12 more)

### Community 27 - "Printer Service Base"

Cohesion: 0.06
Nodes (27): AbstractPrinterService, ESC_POS_COMMANDS, stringToBytes(), CITIZEN_COMMANDS, EPSON_COMMANDS, GENERIC_COMMANDS, getCommandSet(), getCommandSetForModel() (+19 more)

### Community 28 - "Electron IPC & Bridges"

Cohesion: 0.06
Nodes (41): cancelPayment(), collectPayment(), connectReader(), disconnectReader(), discoverReaders(), https, initPayment(), discoverPrinters() (+33 more)

### Community 29 - "Reporting Builders & Analytics"

Cohesion: 0.10
Nodes (44): loadPurchasingReportData(), buildFinanceOpsReport(), buildShiftsReport(), computeDiscountsReport(), computeProfitReport(), computeReturnsAndExchangesReport(), computeTaxBreakdown(), buildProductsReport() (+36 more)

### Community 30 - "Browser Secrets Service"

Cohesion: 0.06
Nodes (5): BrowserSecretsService, KeychainSecretsService, ReactNativeKeychain, MemorySecretsService, SecretsServiceInterface

### Community 31 - "Checkout Modal & Tender UI"

Cohesion: 0.09
Nodes (34): CashTenderStep(), CashTenderStepProps, CheckoutModal(), CheckoutModalProps, ModalStep, PaymentMethod, CheckoutModalHeader(), CheckoutModalHeaderProps (+26 more)

### Community 32 - "Onboarding Flow & Context"

Cohesion: 0.07
Nodes (23): logger, OnboardingContext, OnboardingContextType, OnboardingProvider(), useOnboardingContext(), getDeferredFeatures(), getLocalCategoryService(), getLocalProductService() (+15 more)

### Community 33 - "Customer Display Factory"

Cohesion: 0.08
Nodes (11): HardwareStatusScreenProps, CustomerDisplayServiceFactory, CustomerDisplaySettings, DEFAULT_DISPLAY_SETTINGS, DisplayType, CustomerDisplayServiceInterface, CustomerDisplayState, DisplayConnectionConfig (+3 more)

### Community 34 - "Package Dev Dependencies"

Cohesion: 0.04
Nodes (45): devDependencies, @babel/core@^7.29.7, @commitlint/cli@^21.2.4, @commitlint/config-conventional@^21.2.4, concurrently@^10.0.7, electron-builder@^26.18.0, eslint@10.15.0, expo-atlas@^0.5.0 (+37 more)

### Community 35 - "Token Service"

Cohesion: 0.09
Nodes (18): handleLogin(), TokenService, TokenServiceFactory, TokenInfo, TokenProviderFunction, TokenServiceInterface, TokenType, ACCESS (+10 more)

### Community 36 - "Auth Attempt Limiter"

Cohesion: 0.14
Nodes (15): getUserRepository(), AuthAttemptLimiter, AUTH_METHOD_INFO, AuthMethodInfo, AuthResult, OFFLINE_AUTH_METHODS, ONLINE_AUTH_METHODS, PasswordAuthProvider (+7 more)

### Community 37 - "Daily Report & Tab Props"

Cohesion: 0.12
Nodes (35): dailyReportService, InventoryReportTabProps, ProductsReportTabProps, PurchasingReportTabProps, SalesReportTabProps, useReporting(), UseReportingResult, buildFinanceOpsTabCsv() (+27 more)

### Community 38 - "Procurement Repository"

Cohesion: 0.06
Nodes (3): itemEffectiveTotal(), itemReceivedValue(), ProcurementRepository

### Community 39 - "Base Inventory Service"

Cohesion: 0.09
Nodes (22): BaseInventoryService, MagentoProductResponse, MagentoSourceItem, MagentoSourceItemsResponse, MagentoStockItemResponse, PlatformConfigRequirements, PlatformInventoryConfig, PrestaShopInventoryService (+14 more)

### Community 40 - "Catalogue (Services)"

Cohesion: 0.10
Nodes (4): PrestaShopProductService, ShopifyProductService, ProductServiceFactory, ProductServiceInterface

### Community 41 - "Multi Register (Services)"

Cohesion: 0.10
Nodes (21): PaymentIntentClient, paymentIntentClient, ADR-0015, ACTIVE_STATES, CancelPaymentInput, CancelPaymentResult, InitiatePaymentInput, InitiatePaymentResult (+13 more)

### Community 42 - "Returns (Repositories)"

Cohesion: 0.07
Nodes (7): InstoreApiReturnRepository, OfflineReturnRepository, CreateReturnInput, RefundStatus, ReturnRepository, returnRepository, ReturnRow

### Community 43 - "Procurement (Utils)"

Cohesion: 0.08
Nodes (21): getStoreCreditRepository(), StoreCreditService, PaymentStatus, allocateLandedUnitCosts(), calculateLineTotals(), calculatePOTotals(), computeWeightedAverageCost(), formatPONumberSequence() (+13 more)

### Community 44 - "Hardware (Services)"

Cohesion: 0.08
Nodes (7): PrinterDiscoveryModalProps, PrinterScreen(), handlePrintReceipt(), MobilePrinterDiscovery, mobilePrinterDiscovery, PrinterServiceFactory, PrinterConfig

### Community 45 - "Authentication (Repositories)"

Cohesion: 0.06
Nodes (4): PermissionRepository, LoyaltyRepository, StoreCreditRepository, generateUUID()

### Community 46 - "Returns (Services)"

Cohesion: 0.09
Nodes (12): InventoryReportingService, handleConfirm(), exportPurchaseOrderDetailCsvString(), fmt(), formatDebitNoteSequence(), getReturnRepository(), calcTotals(), ExchangeService (+4 more)

### Community 47 - "Authentication (Components)"

Cohesion: 0.12
Nodes (26): ManagerApprovalModal(), styles, PinAuthForm(), PinAuthFormProps, PinDisplay(), PinDisplayProps, styles, PinKeypad() (+18 more)

### Community 48 - "Authentication (Services)"

Cohesion: 0.07
Nodes (6): AuthMethodSwitcherProps, AuthMethodProvider, AuthService, BiometricAuthProvider, PlatformAuthProvider, RfidNfcAuthProvider

### Community 49 - "Hardware (Services)"

Cohesion: 0.08
Nodes (16): CARD_READER_VENDORS, cardReaderDetection, DetectedCardReader, ElectronPrinterService, PlatformInfo, usePlatform(), DeviceSize, ElectronSecretsService (+8 more)

### Community 50 - "Returns (Services)"

Cohesion: 0.10
Nodes (13): useRefund(), mapRow(), ProcessReturnInput, ReturnService, returnService, computeLineRefundable(), COUNTED_RETURN_STATUSES, linePaidCents() (+5 more)

### Community 52 - "Payments (Services)"

Cohesion: 0.10
Nodes (20): CommonError, ImplComponent, loadBridgeImpl(), logger, Reader, StripeTerminalBridgeActions, StripeTerminalBridgeContext, StripeTerminalBridgeProvider() (+12 more)

### Community 53 - "Authentication (Repositories)"

Cohesion: 0.12
Nodes (16): UserManagementAction, useUsers(), UseUsersReturn, assertValidRole(), InstoreApiUserRepository, toUser(), VALID_ROLES, CreateUserInput (+8 more)

### Community 54 - "Orders Sync (Services)"

Cohesion: 0.13
Nodes (5): BigCommerceSyncService, ShopifySyncService, WooCommerceSyncService, SyncError, SyncOptions

### Community 55 - "Hardware (Services)"

Cohesion: 0.09
Nodes (8): ElectronScannerService, USBScannerService, HidCaptureField(), HidCaptureFieldProps, styles, HidBurstConfig, HidBurstDetector, HidKeyResult

### Community 56 - "Orders Sync (Services)"

Cohesion: 0.13
Nodes (15): MagentoSyncService, offlineSyncService, SyncDirection, BIDIRECTIONAL, ECOMMERCE_TO_POS, POS_TO_ECOMMERCE, SyncEntityType, ALL (+7 more)

### Community 57 - "Platform Clients (Services)"

Cohesion: 0.10
Nodes (15): BasketPanelProps, UseCheckoutOptions, ServiceConfigBridge, ProductVariantPickerModalProps, PlatformRadioGroupProps, ECommercePlatform, BIGCOMMERCE, COMMERCEFULL (+7 more)

### Community 58 - "Fiscal (Services)"

Cohesion: 0.14
Nodes (17): FiscalChainStateRow, fiscalRecordRepository, FiscalTransmissionRow, escapeXml(), getFiscalAuthorityCredentials(), stores, FiscalTransmissionDrainer, fiscalTransmissionDrainer (+9 more)

### Community 59 - "Shared Repositories"

Cohesion: 0.09
Nodes (6): CommercefullSyncService, CommercefullWebhookReceiver, WebhookDeliveryClaim, WebhookDeliveryRepository, WebhookDeliveryRow, WebhookDeliveryStore

### Community 60 - "App.Json"

Cohesion: 0.06
Nodes (31): backgroundColor, backgroundImage, foregroundImage, adaptiveIcon, package, permissions, expo, android (+23 more)

### Community 61 - "Customers (Repositories)"

Cohesion: 0.10
Nodes (7): InstoreApiLoyaltyRepository, instoreApiLoyaltyRepository, LoyaltyAccountRow, LoyaltyLedger, loyaltyRepository, LoyaltyTransactionRow, LoyaltyTransactionType

### Community 62 - "Platform Clients (Services)"

Cohesion: 0.11
Nodes (14): COMMERCEFULL_API_VERSION, SHOPIFY_API_VERSION, EcommerceSettingsStorage, store, PaymentSettingsStorage, settingsStore, stripeNfcApiKeyStore, LEGACY_SECRET_KEYS (+6 more)

### Community 63 - "Payments (Services)"

Cohesion: 0.09
Nodes (4): PaymentService, isExpoGo(), isMockMode(), PaymentServiceFactory

### Community 64 - "Shared Services"

Cohesion: 0.11
Nodes (12): LogEntry, LogLevel, DEBUG, ERROR, INFO, WARN, LogPayload, LogTransport (+4 more)

### Community 65 - "Shared Services"

Cohesion: 0.06
Nodes (32): SecretKeys, ADYEN_API_KEY, ADYEN_CLIENT_KEY, BIGCOMMERCE_ACCESS_TOKEN, BIGCOMMERCE_CLIENT_ID, BIGCOMMERCE_STORE_HASH, COMMERCEFULL_API_KEY, COMMERCEFULL_API_SECRET (+24 more)

### Community 66 - "Orders Sync (Components)"

Cohesion: 0.13
Nodes (24): MoreStackScreenProps, DailyReportData, getOrderStatusColor(), getOrderStatusText(), OrderCard(), OrderHistoryHeader(), OrderHistoryHeaderProps, OrderHistoryListItem() (+16 more)

### Community 67 - "Basket (Services)"

Cohesion: 0.18
Nodes (3): Basket, BasketService, BasketServiceInterface

### Community 68 - "Reporting (Services)"

Cohesion: 0.10
Nodes (28): inventoryReportingService, FinanceOpsReportTabProps, loadInventoryReportData(), logger, mapValuationItem(), buildCostLookup(), parseZReportPayload(), DiscountCodeBreakdownRow (+20 more)

### Community 69 - "Hardware (Services)"

Cohesion: 0.15
Nodes (10): HardwareServices, HardwareStatus, CashDrawerServiceFactory, CashDrawerServiceInterface, DrawerDriverType, ElectronDrawerDriver, NoOpDrawerDriver, PrinterDrawerDriver (+2 more)

### Community 70 - ".Github"

Cohesion: 0.07
Nodes (29): runs-on, steps, default, description, options, required, type, YARN_CACHE_FOLDER (+21 more)

### Community 71 - "Fiscal (Services)"

Cohesion: 0.16
Nodes (5): FiscalAuthorityOutcome, FiscalRecord, ShiftFiscalSummary, OfflineFiscalService, mapFiscalRecord()

### Community 72 - "Orders Sync (Services)"

Cohesion: 0.12
Nodes (7): BasePlatformSyncService, CommercefullWebhookEvent, WebhookEventListener, PlatformSyncConfig, PlatformSyncConfigRequirements, PlatformSyncServiceInterface, ShopifyShopResponse

### Community 74 - ".Github"

Cohesion: 0.07
Nodes (28): CI, YARN_ENABLE_GLOBAL_CACHE, release_type, jobs, release, name, on, workflow_dispatch (+20 more)

### Community 75 - "Shared Utils"

Cohesion: 0.13
Nodes (22): RFC-2898, SIGNATURE_HEADERS, SIGNATURE_WINDOW_MS, SignedRequestHeaders, signRequest(), ADR-0018, bytesToHex(), hashPin() (+14 more)

### Community 76 - "Authentication (Services)"

Cohesion: 0.12
Nodes (9): AuthProvider(), authConfig, AuthConfigService, KEYS, ALL_AUTH_METHODS, AuthMethodType, AuthMode, getAuthMethodsForMode() (+1 more)

### Community 77 - "Catalogue (Services)"

Cohesion: 0.17
Nodes (4): BaseCategoryService, PlatformCategoryConfig, PlatformConfigRequirements, SyliusCategoryService

### Community 78 - "Catalogue (Services)"

Cohesion: 0.20
Nodes (5): CategoryServiceFactory, CategoryServiceInterface, CommercefullCategoryService, MagentoCategoryService, PrestaShopCategoryService

### Community 79 - "Catalogue (Services)"

Cohesion: 0.15
Nodes (4): Category, BigCommerceCategoryService, ShopifyCategoryService, WooCommerceCategoryService

### Community 80 - "Hardware (Utils)"

Cohesion: 0.11
Nodes (19): useHardwareStatus(), DEFAULT_PRINTER_SETTINGS, PrinterSettings, usePrinterSettings(), HardwareStatusScreen(), PrinterConnectionType, BLUETOOTH, NETWORK (+11 more)

### Community 81 - "Onboarding (Screens)"

Cohesion: 0.11
Nodes (19): OfflineCategoryCard(), OfflineCategoryCardProps, offlineSetupStyles, OfflineStoreDetailsSection(), OfflineStoreDetailsSectionProps, DEFAULT_CONFIG, OfflineCategory, OfflineProduct (+11 more)

### Community 82 - "Shared Locales"

Cohesion: 0.08
Nodes (21): expo-localization@~58.0.5, i18next@27.2.2, react-i18next@18.0.3, expo-localization, i18next, react-i18next, isRTL(), applyLanguageDirection() (+13 more)

### Community 83 - "Orders Sync (Services)"

Cohesion: 0.18
Nodes (3): CompositeSyncService, SyncServiceFactory, SyncServiceInterface

### Community 84 - "Platform Clients (Services)"

Cohesion: 0.12
Nodes (9): CreateTaxProfileInput, TaxProfileRepository, taxProfileRepository, TaxProfileRow, UpdateTaxProfileInput, resolveOfflineTaxRate(), logger, TaxProfileService (+1 more)

### Community 85 - ".Github"

Cohesion: 0.07
Nodes (26): EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK, YARN_CACHE_FOLDER, YARN_ENABLE_GLOBAL_CACHE, jobs, test-lint-build, os, name, on (+18 more)

### Community 86 - "Package.Json"

Cohesion: 0.07
Nodes (27): scripts, android, depnedency:check, desktop, desktop:build, desktop:build-linux, desktop:build-mac, desktop:build-win (+19 more)

### Community 87 - "Orders Sync (Services)"

Cohesion: 0.30
Nodes (11): QuotedTotals, noteHasReference(), noteWithReference(), ORDER_REFERENCE_PREFIX, orderReferenceMarker(), Discount, OrderLineItem, TaxQuote (+3 more)

### Community 88 - "Orders Sync (Hooks)"

Cohesion: 0.18
Nodes (18): useOrderHistory(), UseOrderHistoryReturn, useOrders(), deleteOrder(), getItemCounts(), mapRow(), SyncQueueOrder, useSyncQueue() (+10 more)

### Community 89 - "Payments (Services)"

Cohesion: 0.13
Nodes (6): AdyenService, ADR-0015, PaymentOutcome, PaymentRequest, PaymentServiceInterface, getStoreCurrencyCode()

### Community 90 - "Customers (Repositories)"

Cohesion: 0.13
Nodes (8): LocalCustomer, LocalCustomerRepository, localCustomerRepository, LocalCustomerRow, mapRow(), UpdateLocalCustomerInput, UpsertLocalCustomerInput, LocalCustomerService

### Community 91 - "Hardware (Services)"

Cohesion: 0.10
Nodes (10): ScannerType, BLUETOOTH, CAMERA, QR_HARDWARE, USB, BLE_SCANNER_PRESETS, BleScannerPreset, DEFAULT_SCANNER_SETTINGS (+2 more)

### Community 92 - "Inventory (Services)"

Cohesion: 0.14
Nodes (5): InventoryResult, InstoreApiInventoryService, inventoryKey(), OfflineInventoryService, parseInventoryKey()

### Community 93 - "Multi Register (Services)"

Cohesion: 0.13
Nodes (6): InstoreApiPaymentService, isTerminalState(), PaymentResultCardProps, StripeNfcPaymentTerminalProps, PaymentTerminalScreenProps, PaymentResponse

### Community 94 - "Catalogue (Services)"

Cohesion: 0.11
Nodes (11): DataContext, DataContextType, DataProvider(), getLocalCategoryService(), useOfflineCategories(), UseOfflineCategoriesReturn, getLocalProductService(), useOfflineProducts() (+3 more)

### Community 95 - "Reporting (Services)"

Cohesion: 0.16
Nodes (4): ShiftData, fetchUnitCostFallbackMap(), ReportingService, FilterOption

### Community 96 - "Orders Sync (Services)"

Cohesion: 0.16
Nodes (3): Order, BigCommerceOrderService, PlatformOrderServiceInterface

### Community 98 - "Basket (Services)"

Cohesion: 0.11
Nodes (3): BasketRepository, BasketServiceFactory, LoggerInterface

### Community 99 - "Catalogue (Services)"

Cohesion: 0.14
Nodes (3): Product, InstoreApiProductService, InstoreApiSearchService

### Community 101 - "Fiscal (Services)"

Cohesion: 0.23
Nodes (11): EsVerifactuAdapter, amount(), buildAltaXml(), buildAnulacionXml(), buildVerifactuQrUrl(), computeHuella(), VerifactuAltaPayload, VerifactuContext (+3 more)

### Community 102 - "Hardware (Hooks)"

Cohesion: 0.12
Nodes (10): toFactoryType(), useScanner(), discoverDevices(), handleExternalScan(), testConnection(), useScannerSettings(), ScannerServiceFactory, ScannerSetupStep() (+2 more)

### Community 104 - "Package.Json"

Cohesion: 0.09
Nodes (22): build, appId, directories, electronFuses, extends, extraMetadata, extraResources, files (+14 more)

### Community 106 - "Catalogue (Services)"

Cohesion: 0.19
Nodes (15): VariantPickerProps, DisplayProduct, toDisplayProduct(), mapToUnifiedProducts(), resolveDisplayProduct(), getDefaultVariant(), UnifiedProductOption, UnifiedProductVariant (+7 more)

### Community 107 - "Settings (Screens)"

Cohesion: 0.15
Nodes (15): ProductOption, ProductVariant, ProductFormModal(), ProductFormModalProps, ProductManagementTab(), handleAddProduct(), handleSaveProduct(), resetForm() (+7 more)

### Community 109 - "Package.Json"

Cohesion: 0.11
Nodes (18): js, prettier, prettierConfig, reactHooks, ts, tsParser, eslint-config-prettier@10.1.8, @eslint/js@10.0.1 (+10 more)

### Community 110 - "Authentication (Repositories)"

Cohesion: 0.16
Nodes (4): assertValidRole(), rowToUser(), UserRepository, isCurrentPinHash()

### Community 112 - "Fiscal (Services)"

Cohesion: 0.30
Nodes (8): DeTseAdapter, FiscalAuthorityAdapter, UnsupportedAuthorityError, FrNf525Adapter, NullAuthorityAdapter, RecordOnlyAuthorityAdapter, FiscalJurisdiction, FiscalStatus

### Community 113 - "Inventory (Services)"

Cohesion: 0.23
Nodes (9): InventoryUpdate, InventoryUpdateResult, pendingInventoryStore, PendingInventoryUpdate, BigCommerceProductInventory, BigCommerceProductInventoryResponse, BigCommerceVariantInventory, RetryingInventoryService (+1 more)

### Community 114 - "Shared Utils"

Cohesion: 0.16
Nodes (16): CapabilityFeature, platformCapabilityService, BASKET_MODE_LABEL, CAPABILITY_BADGE, CAPABILITY_FEATURES, CapabilitySummaryPanel(), CapabilitySummaryPanelProps, styles (+8 more)

### Community 115 - "Catalogue (Services)"

Cohesion: 0.22
Nodes (16): useCategoryNavigation(), useUnifiedCategories(), UseUnifiedCategoriesReturn, UseUnifiedCategoriesState, buildCategoryTree(), sortChildren(), findCategoryInTree(), getCategoryAncestors() (+8 more)

### Community 116 - "Catalogue (Services)"

Cohesion: 0.21
Nodes (13): useUnifiedProducts(), UseUnifiedProductsReturn, UseUnifiedProductsState, toProductSummary(), UnifiedProduct, UnifiedProductImage, UnifiedProductQueryOptions, UnifiedProductResult (+5 more)

### Community 117 - "Fiscal (Services)"

Cohesion: 0.17
Nodes (11): FiscalRecordRow, canonicalize(), sortRecursively(), ChainVerification, FiscalRecordType, offlineFiscalService, InstoreApiFiscalRecordRow, POSConfig (+3 more)

### Community 118 - "Inventory (Services)"

Cohesion: 0.15
Nodes (9): LabelFormatCardProps, InventoryAdjustmentMeta, useInventory(), BarcodeLabelService, barcodeLabelService, LabelData, LabelFormat, PrintResult (+1 more)

### Community 119 - "Inventory (Services)"

Cohesion: 0.16
Nodes (4): CompositeInventoryService, instoreApiInventoryService, offlineInventoryService, PlatformInventoryServiceInterface

### Community 120 - "Procurement (Services)"

Cohesion: 0.14
Nodes (8): InventoryCountItemRow, InventoryCountRow, CountItemInput, CountMovementUpdate, CountVarianceSummary, FinaliseResult, InventoryCountService, inventoryCountService

### Community 121 - "Shared Services"

Cohesion: 0.13
Nodes (8): addRequestToQueue(), keyValueRepositoryAdapter, QueuedRequest, SyncStoreState, useSyncStore, QueuedApiService, QueueManager, queueManager

### Community 123 - "Catalogue (Services)"

Cohesion: 0.21
Nodes (16): BigCommerceCategory, generateCategoryId(), GenericCategory, MagentoCategory, mapBigCommerceCategory(), mapGenericCategory(), mapMagentoCategory(), mapPrestaShopCategory() (+8 more)

### Community 124 - "Inventory (Services)"

Cohesion: 0.14
Nodes (12): CategoryValuationRow, InventoryReportProductInput, InventoryReportVariantInput, InventoryValuationItem, LowAndOutOfStockReport, SnapshotOptions, StockValuationReport, StockMovementFilter (+4 more)

### Community 127 - "Catalogue (Utils)"

Cohesion: 0.32
Nodes (12): CategoryContext, CategoryContextType, CategoryProvider(), UnifiedCategory, CategorySelectionState, effectiveCategoryId(), EMPTY_SELECTION, getSubRow() (+4 more)

### Community 130 - "Platform Clients (Services)"

Cohesion: 0.19
Nodes (5): PrinterConnectionType, StripeApiClient, StripeConfig, isDevelopmentRuntime(), isMockFlagEnabled()

### Community 132 - "Payments (Services)"

Cohesion: 0.21
Nodes (5): delay(), mockId(), MockPaymentService, randomCardBrand(), randomLast4()

### Community 133 - "Reporting (Services)"

Cohesion: 0.26
Nodes (15): ReportControls(), handleApplyCustom(), ReportControlsProps, addLocalDays(), buildCustomDateRange(), buildReportFilename(), getPresetDateRange(), getPreviousPeriodRange() (+7 more)

### Community 134 - "App"

Cohesion: 0.21
Nodes (12): CapabilityFeatureKey, ComposedMenuItem, composeMoreMenu(), MENU_ORDER, MORE_MENU_DEFINITIONS, MoreMenuKey, CapabilityGateResult, evaluateCapabilityGate() (+4 more)

### Community 136 - "Fiscal (Services)"

Cohesion: 0.19
Nodes (3): getFiscalAuthorityAdapter(), FiscalService, InstoreApiFiscalService

### Community 137 - "Inventory (Services)"

Cohesion: 0.17
Nodes (3): BigCommerceInventoryService, ShopifyInventoryService, WooCommerceInventoryService

### Community 138 - "Multi Register (Services)"

Cohesion: 0.22
Nodes (3): itemRowToInput(), orderRowToInput(), PendingOrderStore

### Community 142 - "Shared Utils"

Cohesion: 0.15
Nodes (12): MainTabNavigatorProps, MoreMenuComposerInput, MoreMenuScreenProps, MoreNavigatorProps, UserRole, MainMenuProps, SettingsTabComposerInput, PlatformCapabilities (+4 more)

### Community 148 - "Settings (Utils)"

Cohesion: 0.32
Nodes (12): ECommerceSettings, PlatformCredentialFields(), PlatformCredentialFieldsProps, API_KEY_FIELD, buildApiKeyUpdate(), buildNestedUpdate(), buildStoreUrlUpdate(), isPlatformKey() (+4 more)

### Community 150 - "Shared Utils"

Cohesion: 0.18
Nodes (12): CategoryBarProps, ProductCardProps, ProductGridProps, breakpoints, CategoryMode, getProductColumns(), getSaleLayout(), getSaleLayoutClass() (+4 more)

### Community 151 - "Catalogue (Repositories)"

Cohesion: 0.15
Nodes (4): CreateProductVariantInput, ProductVariantRepository, productVariantRepository, ProductVariantRow

### Community 153 - "Onboarding (Screens)"

Cohesion: 0.27
Nodes (12): PlatformConfigurationStep(), handleComplete(), renderBigCommerceForm(), renderCommercefullForm(), renderMagentoForm(), renderPrestaShopForm(), renderShopifyForm(), renderSyliusForm() (+4 more)

### Community 163 - "Catalogue (Services)"

Cohesion: 0.31
Nodes (10): generateCategoryId(), generateProductId(), generateVariantId(), mapImages(), mapServiceProduct(), mapToUnifiedProduct(), mapVariant(), ServiceProduct (+2 more)

### Community 164 - "Shared Services"

Cohesion: 0.24
Nodes (3): getOfflineCatalogueAdapter(), applyWeightedAverageCostUpdates(), OfflineSearchService

### Community 167 - "Settings (Screens)"

Cohesion: 0.31
Nodes (10): CategoryManagementTab(), getSubcategories(), handleAddCategory(), handleDeleteCategory(), handleEditCategory(), handleSaveCategory(), renderCategoryCard(), renderModal() (+2 more)

### Community 168 - "Settings (Screens)"

Cohesion: 0.24
Nodes (6): UsersSettingsTab(), handleAddUser(), handleCreateUser(), handlePinKeyPress(), handleSavePin(), resetForm()

### Community 171 - "Inventory (Services)"

Cohesion: 0.27
Nodes (4): CommercefullInventoryItemRecord, CommercefullInventoryListResponse, CommercefullInventoryLookupResponse, CommercefullInventoryService

### Community 172 - "Onboarding (Screens)"

Cohesion: 0.22
Nodes (3): PaymentProviderStep(), handleNextPress(), validateSettings()

### Community 176 - "Reporting (Services)"

Cohesion: 0.24
Nodes (9): buildReportPdfHtml(), escapeHtml(), parseCsvRows(), PdfDeliveryResult, PdfReportOptions, RFC-4180, WebDocumentLike, WebUrlLike (+1 more)

### Community 177 - "Settings (Contexts)"

Cohesion: 0.33
Nodes (6): SettingsContext, SettingsContextType, SettingsProvider(), useSettingsData(), settingsRepository, useSettings()

### Community 187 - "Package.Json"

Cohesion: 0.21
Nodes (8): lint-staged, *.{js,jsx}, *.{json,md}, *.{ts,tsx}, resolutions, **/nanoid, **/plist, **/@xmldom/xmldom

### Community 188 - "Metro.Config.Js"

Cohesion: 0.29
Nodes (5): config, { getDefaultConfig }, NATIVE_ONLY_MODULES, expo@~58.0.26, expo

### Community 191 - "Onboarding (Screens)"

Cohesion: 0.38
Nodes (5): AdminUserStep(), handleContinueToPin(), handleKeyPress(), validateAndCreate(), validateInfo()

### Community 195 - "Settings (Screens)"

Cohesion: 0.38
Nodes (4): PermissionSetsScreen(), canManageSets(), handleDelete(), handleSave()

### Community 196 - "Settings (Services)"

Cohesion: 0.33
Nodes (6): CapabilityFeatureKey, composeSettingsTabs(), TAB_DEFINITIONS, TAB_ORDER, TabDefinition, getPlatformDisplayName()

### Community 197 - "Tsconfig.Json"

Cohesion: 0.29
Nodes (6): expo/tsconfig.base, compilerOptions, isolatedModules, strict, types, extends

### Community 198 - "Customers (Components)"

Cohesion: 0.47
Nodes (4): CustomerSearchModal(), displayName(), handleSelect(), renderCustomerItem()

### Community 199 - "Hardware (Services)"

Cohesion: 0.33
Nodes (6): PrinterErrorType, CONNECTION_ERROR, HARDWARE_ERROR, OUT_OF_PAPER, PRINTER_BUSY, UNKNOWN_ERROR

### Community 203 - "Shared Components"

Cohesion: 0.47
Nodes (6): NotificationBell(), NotificationDrawer(), formatTimeAgo(), handlePress(), renderItem(), useNotifications()

### Community 205 - "Orders Sync (Screens)"

Cohesion: 0.70
Nodes (5): SyncQueueScreen(), formatTime(), getSyncStatusColor(), getSyncStatusLabel(), renderOrderItem()

### Community 206 - "Electron"

Cohesion: 0.50
Nodes (3): { contextBridge, ipcRenderer }, electron@^45.4.1, electron

### Community 208 - "Package.Json"

Cohesion: 0.50
Nodes (4): reactNativeDirectoryCheck, expo, doctor, exclude

### Community 209 - "Package.Json"

Cohesion: 0.50
Nodes (4): changelog, standard-version, skip, types

### Community 210 - "Catalogue (Components)"

Cohesion: 1.00
Nodes (3): CategoryBarInner(), rootButton(), CategoryButton

## Knowledge Gaps

- **103 isolated node(s):** `ADR-0004`, `ADR-0006`, `ADR-0006`, `CONNECTION_ERROR`, `PRINTER_BUSY` (+98 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1956 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **70 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `LoggerFactory` connect `Base Product Service & Offline` to `Basket & Onboarding UI`, `Platform Clients (Services)`, `Settings Screens & Theme Tokens`, `Payments (Services)`, `Settings & Auth Components`, `Customer Services & Search`, `Orders Sync Repositories & API`, `Refund Services`, `Checkout & Orders Sync Services`, `Procurement Services & Repos`, `Hardware Services`, `Hardware (Services)`, `Multi Register (Services)`, `Shared Search Services`, `Audit, Notifications & Approvals`, `Catalogue & Customer Repos`, `Discounts Services & Repos`, `Base API Client`, `Printer Service Base`, `Hardware (Services)`, `Reporting Builders & Analytics`, `Browser Secrets Service`, `Onboarding Flow & Context`, `Customer Display Factory`, `Platform Clients (Services)`, `Token Service`, `Orders Sync (Services)`, `Daily Report & Tab Props`, `Base Inventory Service`, `Multi Register (Services)`, `Inventory (Services)`, `Hardware (Services)`, `Hardware (Services)`, `Platform Clients (Services)`, `Payments (Services)`, `Hardware (Services)`, `Orders Sync (Services)`, `Platform Clients (Services)`, `Fiscal (Services)`, `Platform Clients (Services)`, `Shared Services`, `Reporting (Services)`, `Hardware (Services)`, `Orders Sync (Services)`, `Authentication (Services)`, `Catalogue (Services)`, `Shared Locales`, `Platform Clients (Services)`, `Orders Sync (Services)`, `Payments (Services)`, `Customers (Repositories)`, `Hardware (Services)`, `Catalogue (Services)`, `Basket (Services)`, `Inventory (Services)`, `Shared Utils`, `Fiscal (Services)`, `Inventory (Services)`, `Inventory (Services)`, `Procurement (Services)`, `Shared Services`, `Inventory (Services)`?**
  _High betweenness centrality (0.162) - this node is a cross-community bridge._
- **What connects `ADR-0004`, `ADR-0006`, `ADR-0006` to the rest of the system?**
  _103 weakly-connected nodes found - possible missing edges._
- **Should `Basket & Onboarding UI` be split into smaller, more focused modules?**
  _Cohesion score 0.03081814846520729 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Basket & Onboarding UI` to `Auth Context & Procurement Screens`, `Navigation, Basket & Catalogue UI`, `Settings Screens & Theme Tokens`, `Settings & Auth Components`, `Shared Search Services`, `Customer Services & Search`, `Hardware (Services)`, `Multi Register (Services)`, `Inventory (Screens)`, `Basket (Contexts)`, `Audit, Notifications & Approvals`, `Returns & Customer Profile UI`, `Package Dependencies`, `Settings (Utils)`, `Reporting Tab Components`, `More Navigator & Routes`, `Base Product Service & Offline`, `Checkout Modal & Tender UI`, `Onboarding Flow & Context`, `Auth Attempt Limiter`, `Daily Report & Tab Props`, `Authentication (Components)`, `Hardware (Services)`, `Returns (Services)`, `Settings (Contexts)`, `Payments (Services)`, `Authentication (Repositories)`, `Hardware (Services)`, `Orders Sync (Components)`, `Hardware (Services)`, `Hardware (Utils)`, `Onboarding (Screens)`, `Orders Sync (Hooks)`, `Catalogue (Services)`, `Catalogue (Services)`, `Settings (Screens)`, `Shared Utils`, `Catalogue (Services)`, `Catalogue (Services)`, `Inventory (Services)`, `Catalogue (Utils)`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **Should `Auth Context & Procurement Screens` be split into smaller, more focused modules?**
  _Cohesion score 0.030476190476190476 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `Basket & Onboarding UI` to `Auth Context & Procurement Screens`, `Navigation, Basket & Catalogue UI`, `Platform Clients (Services)`, `Settings & Auth Components`, `Settings Screens & Theme Tokens`, `Customer Services & Search`, `Multi Register (Services)`, `Inventory (Screens)`, `Basket (Contexts)`, `Audit, Notifications & Approvals`, `Returns & Customer Profile UI`, `Package Dependencies`, `Settings (Utils)`, `Reporting Tab Components`, `More Navigator & Routes`, `Browser Secrets Service`, `Checkout Modal & Tender UI`, `Onboarding Flow & Context`, `Auth Attempt Limiter`, `Orders Sync (Services)`, `Daily Report & Tab Props`, `Authentication (Components)`, `Reporting (Services)`, `Hardware (Services)`, `Payments (Services)`, `Hardware (Services)`, `Orders Sync (Components)`, `Hardware (Utils)`, `Onboarding (Screens)`, `Shared Locales`, `Orders Sync (Hooks)`, `Catalogue (Services)`, `Settings (Screens)`, `Shared Utils`, `Shared Services`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Should `Navigation, Basket & Catalogue UI` be split into smaller, more focused modules?**
  _Cohesion score 0.03143205527706273 - nodes in this community are weakly interconnected._
