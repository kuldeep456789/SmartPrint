export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  correlationId: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    statusCode: number;
    details?: unknown;
  };
  correlationId: string;
}
