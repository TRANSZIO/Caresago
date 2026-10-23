/**
 * Unified API & form error parser for inline field validation and banner messages.
 */
export interface ParsedApiError {
  message: string;
  fieldErrors: Record<string, string>;
}

export function parseApiError(err: unknown, defaultMessage = 'An unexpected error occurred.'): ParsedApiError {
  const fieldErrors: Record<string, string> = {};
  let message = defaultMessage;

  if (!err || typeof err !== 'object') {
    return { message, fieldErrors };
  }

  const errObj = err as {
    response?: {
      data?: {
        message?: string;
        details?: Array<{ field?: string; message?: string }> | Record<string, string>;
        error?: {
          message?: string;
          details?: Array<{ field?: string; message?: string }>;
        };
      };
    };
    message?: string;
  };

  const responseData = errObj.response?.data;

  // 1. Extract message
  if (responseData?.message) {
    message = responseData.message;
  } else if (responseData?.error?.message) {
    message = responseData.error.message;
  } else if (errObj.message) {
    message = errObj.message;
  }

  // 2. Extract structured details from Zod/backend validation
  const details = responseData?.details || responseData?.error?.details;
  if (Array.isArray(details)) {
    const detailMessages: string[] = [];
    for (const item of details) {
      if (item.field && item.message) {
        // Extract root property name (e.g. "body.username" or "role_ids.0" -> "role_ids")
        const fieldKey = item.field.split('.').pop() || item.field;
        fieldErrors[fieldKey] = item.message;
        fieldErrors[item.field] = item.message;
        detailMessages.push(item.message);
      }
    }
    // If backend returns generic "Input validation failed.", replace with specific issues
    if (detailMessages.length > 0 && (message === 'Input validation failed.' || message === defaultMessage || message.toLowerCase().includes('validation failed'))) {
      message = detailMessages.join(', ');
    }
  } else if (details && typeof details === 'object') {
    const detailMessages: string[] = [];
    for (const [k, v] of Object.entries(details)) {
      if (typeof v === 'string') {
        fieldErrors[k] = v;
        detailMessages.push(v);
      }
    }
    if (detailMessages.length > 0 && (message === 'Input validation failed.' || message === defaultMessage || message.toLowerCase().includes('validation failed'))) {
      message = detailMessages.join(', ');
    }
  }

  // 3. Fallback heuristic matching for domain-specific backend errors
  const lowerMsg = message.toLowerCase();
  if (lowerMsg.includes('username') && (lowerMsg.includes('exist') || lowerMsg.includes('taken') || lowerMsg.includes('required') || lowerMsg.includes('invalid') || lowerMsg.includes('characters') || lowerMsg.includes('least'))) {
    if (!fieldErrors['username']) fieldErrors['username'] = message;
  }
  if (lowerMsg.includes('email') && (lowerMsg.includes('exist') || lowerMsg.includes('taken') || lowerMsg.includes('invalid') || lowerMsg.includes('required'))) {
    if (!fieldErrors['email']) fieldErrors['email'] = message;
  }
  if (lowerMsg.includes('employee id') || lowerMsg.includes('employee_id') || lowerMsg.includes('customer_id')) {
    if (!fieldErrors['employeeId']) fieldErrors['employeeId'] = message;
    if (!fieldErrors['employee_id']) fieldErrors['employee_id'] = message;
    if (!fieldErrors['customer_id']) fieldErrors['customer_id'] = message;
  }
  if (lowerMsg.includes('mobile') || lowerMsg.includes('phone')) {
    if (!fieldErrors['mobileNumber']) fieldErrors['mobileNumber'] = message;
    if (!fieldErrors['phone']) fieldErrors['phone'] = message;
  }
  if (lowerMsg.includes('password')) {
    if (!fieldErrors['password']) fieldErrors['password'] = message;
  }
  if (lowerMsg.includes('role') && (lowerMsg.includes('select') || lowerMsg.includes('assign') || lowerMsg.includes('required'))) {
    if (!fieldErrors['selectedRoleId']) fieldErrors['selectedRoleId'] = message;
    if (!fieldErrors['role_ids']) fieldErrors['role_ids'] = message;
  }
  if (lowerMsg.includes('role with name') || (lowerMsg.includes('role_name') && lowerMsg.includes('exist'))) {
    if (!fieldErrors['role_name']) fieldErrors['role_name'] = message;
    if (!fieldErrors['roleName']) fieldErrors['roleName'] = message;
  }
  if (lowerMsg.includes('role_code') || (lowerMsg.includes('code') && lowerMsg.includes('role') && lowerMsg.includes('exist'))) {
    if (!fieldErrors['role_code']) fieldErrors['role_code'] = message;
    if (!fieldErrors['roleCode']) fieldErrors['roleCode'] = message;
  }

  return { message, fieldErrors };
}
