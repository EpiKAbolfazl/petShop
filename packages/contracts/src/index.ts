export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface SuccessResponse<T> {
  success: true;
  data: T;
  meta: PaginationMeta | null;
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    fields?: Record<string, string[]>;
    requestId: string;
  };
}

export interface HealthData {
  status: 'ok';
}

export type UserRole = 'customer' | 'admin';

export interface AuthUser {
  id: string;
  username: string | null;
  email: string | null;
  mobile: string;
  role: UserRole;
  isMobileVerified: boolean;
}

export interface RegistrationData {
  user: AuthUser;
  verificationRequired: true;
  otp: OtpTiming;
}

export interface AuthenticationData {
  user: AuthUser;
  accessToken: string;
  expiresIn: number;
}

export interface AcceptedData {
  accepted: true;
}

export interface OtpTiming {
  expiresIn: number;
  resendAfter: number;
}

export interface OtpDispatchData extends AcceptedData {
  otp: OtpTiming;
}

export interface MobileVerificationData {
  verified: true;
}

export interface PasswordResetData {
  reset: true;
}

export interface LogoutData {
  loggedOut: true;
}

export interface RegistrationRequest {
  mobile: string;
  username?: string;
  email?: string;
  password: string;
  passwordConfirmation: string;
}

export interface VerifyMobileRequest {
  mobile: string;
  code: string;
}

export interface ResendOtpRequest {
  mobile: string;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface ForgotPasswordRequest {
  mobile: string;
}

export interface ResetPasswordRequest {
  mobile: string;
  code: string;
  password: string;
  passwordConfirmation: string;
}

export interface CustomerProfileUpdate {
  username?: string | null | undefined;
  email?: string | null | undefined;
}

export interface CustomerAddressInput {
  recipientName: string;
  mobile: string;
  province: string;
  city: string;
  postalAddress: string;
  postalCode: string;
  label?: string | null | undefined;
  isDefault?: boolean | undefined;
}

export interface CustomerAddress extends Omit<
  CustomerAddressInput,
  'label' | 'isDefault'
> {
  id: string;
  label: string | null;
  isDefault: boolean;
}

export interface FavoriteState {
  isFavorite: boolean;
}

export interface CustomerFavorite {
  productId: string;
  product: CatalogProduct | null;
}

export interface CatalogCategoryRef {
  id: string;
  slug: string;
  name: string;
}

export interface CatalogCategory extends CatalogCategoryRef {
  parentId: string | null;
  description: string | null;
}

export interface CatalogCategoryDetails extends CatalogCategory {
  categoryPath: CatalogCategoryRef[];
  children: CatalogCategoryRef[];
}

export interface CatalogImage {
  storageKey: string;
  altText: string;
}

export interface CatalogProduct {
  id: string;
  slug: string;
  title: string;
  category: CatalogCategoryRef;
  /** Integer Iranian toman as a decimal string to preserve bigint precision. */
  priceToman: string;
  isInStock: boolean;
  ratingAverage: number | null;
  ratingCount: number;
  image: CatalogImage | null;
}

export interface CatalogProductDetails extends CatalogProduct {
  /** Current stock capped by the maximum quantity allowed in one cart line. */
  purchaseLimit: number;
  description: string;
  categoryPath: CatalogCategoryRef[];
  images: CatalogImage[];
  /** One count for each score, from one star through five stars. */
  ratingDistribution: [number, number, number, number, number];
}

export type AdminProductStatus = 'active' | 'inactive' | 'deleted';

export interface AdminProductSummary {
  id: string;
  title: string;
  slug: string;
  category: { id: string; name: string; isAvailable: boolean };
  priceToman: string;
  stockQuantity: number;
  status: AdminProductStatus;
  isFeatured: boolean;
  revision: string;
}

export interface AdminProduct extends AdminProductSummary {
  description: string;
}

export interface AdminProductImage extends CatalogImage {
  id: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface AdminProductImages {
  revision: string;
  images: AdminProductImage[];
}

export interface AdminProductImageOrder {
  revision: string;
  ids: string[];
}

export interface AdminProductInput {
  title: string;
  slug: string;
  categoryId: string;
  description: string;
  priceToman: string;
  stockQuantity: number;
  isFeatured: boolean;
}

export interface AdminProductUpdate extends AdminProductInput {
  revision: string;
}

export interface AdminProductVisibility {
  isActive: boolean;
  revision: string;
}

export interface AdminProductDelete {
  revision: string;
}

export interface CatalogProductComment {
  id: string;
  content: string;
  createdAt: string;
  isVerifiedPurchase: boolean;
}

export interface CommentInput {
  content: string;
}

export interface CreateCommentInput extends CommentInput {
  productId: string;
}

export interface RatingInput {
  score: number;
}

export type CommentStatus = 'pending' | 'approved' | 'rejected' | 'hidden';
export type ModeratedCommentStatus = Exclude<CommentStatus, 'pending'>;

export interface CustomerComment extends CatalogProductComment {
  status: CommentStatus;
  moderationReason: string | null;
}

export interface AdminComment extends CustomerComment {
  product: Pick<FeedbackProduct, 'id' | 'title'>;
  authorUsername: string | null;
  moderatedAt: string | null;
  revision: string;
}

export interface CommentModerationInput {
  status: ModeratedCommentStatus;
  reason?: string;
  revision: string;
}

export interface AdminOverview {
  productCount: number;
  lowStockProductCount: number;
  pendingOrderCount: number;
  pendingCommentCount: number;
  recentModeration: {
    id: string;
    productTitle: string;
    status: ModeratedCommentStatus;
    createdAt: string;
  }[];
}

export interface CustomerRating {
  id: string;
  score: number;
  updatedAt: string;
}

export interface FeedbackProduct {
  id: string;
  slug: string | null;
  title: string;
}

export interface CustomerCommentEntry extends CustomerComment {
  product: FeedbackProduct;
}

export interface CustomerRatingEntry extends CustomerRating {
  product: FeedbackProduct;
  canRate: boolean;
}

export interface ProductFeedbackState {
  activeCommentStatus: 'pending' | 'approved' | null;
  isVerifiedPurchase: boolean;
  rating: CustomerRating | null;
}

export type CatalogSort = 'newest' | 'price-asc' | 'price-desc' | 'rating';

export interface CatalogProductQuery {
  q?: string | undefined;
  category?: string | undefined;
  availability?: 'in-stock' | 'out-of-stock' | undefined;
  minPrice?: string | undefined;
  maxPrice?: string | undefined;
  minRating?: number | undefined;
  featured?: boolean | undefined;
  sort?: CatalogSort | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

export interface CartItem {
  productId: string;
  slug: string;
  title: string;
  quantity: number;
  availableQuantity: number;
  isAvailable: boolean;
  unitPriceToman: string;
  lineTotalToman: string;
}

export interface Cart {
  items: CartItem[];
  itemCount: number;
  maxItemQuantity: number;
  subtotalToman: string;
  deliveryToman: string;
  totalToman: string;
  version: string;
}

export interface CartAddRequest {
  productId: string;
  quantity: number;
}

export interface CartQuantityRequest {
  quantity: number;
}

export interface CheckoutRequest {
  addressId: string;
  cartVersion: string;
}

export type OrderStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'returned';

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  totalToman: string;
}

export interface OrderItem {
  productId: string;
  title: string;
  slug: string;
  quantity: number;
  unitPriceToman: string;
  lineTotalToman: string;
}

export interface OrderHistoryEntry {
  id: string;
  previousStatus: OrderStatus | null;
  status: OrderStatus;
  createdAt: string;
}

export interface OrderDetails extends OrderSummary {
  subtotalToman: string;
  deliveryToman: string;
  discountToman: string;
  address: Omit<CustomerAddress, 'id' | 'isDefault'>;
  items: OrderItem[];
  history: OrderHistoryEntry[];
  canCancel: boolean;
}

export interface AdminCategoryInput {
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  sortOrder: number;
}
export interface AdminCategory extends AdminCategoryInput {
  id: string;
  parentName: string | null;
  status: AdminProductStatus;
  revision: string;
  activeProducts: number;
  activeChildren: number;
}
export interface AdminCategoryProduct {
  id: string;
  title: string;
  slug: string;
}
export interface AdminCategoryUpdate extends AdminCategoryInput {
  revision: string;
}
export interface AdminCustomer {
  id: string;
  username: string | null;
  mobile: string;
  email: string | null;
  status: 'active' | 'suspended' | 'deleted';
  isVerified: boolean;
  createdAt: string;
  revision: string;
  orderCount: number;
}
export interface AdminCustomerUpdate {
  status: 'active' | 'suspended';
  revision: string;
}
export interface AdminOrderSummary extends OrderSummary {
  customerId: string;
  customerName: string | null;
}
export interface AdminOrderDetails extends OrderDetails {
  allowedTransitions: OrderStatus[];
  customerId: string;
  history: (OrderHistoryEntry & {
    actorId: string | null;
    reason: string | null;
  })[];
}
export interface AdminOrderUpdate {
  previousStatus: OrderStatus;
  status: OrderStatus;
  reason: string;
}
export interface AdminAuditLog {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  requestId: string | null;
  createdAt: string;
}
