import {
  ALLOWED_FEEDBACK_ATTACHMENT_TYPES,
  attachmentPath,
  MAX_FEEDBACK_ATTACHMENT_BYTES,
  MAX_FEEDBACK_ATTACHMENTS,
} from './feedbackAttachments'

export const validateFeedback = (input: unknown): { valid: boolean; errors: string[] } => {
  const errors: string[] = []
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return { valid: false, errors: ['Invalid feedback'] }
  const body = input as Record<string, unknown>

  // Required fields
  if (typeof body.title !== 'string' || !sanitizeInput(body.title) || /[\r\n]/.test(body.title)) {
    errors.push('Title is required and must be a string')
  }
  if (typeof body.description !== 'string' || !sanitizeInput(body.description)) {
    errors.push('Description is required and must be a string')
  }
  if (!body.type || typeof body.type !== 'string') {
    errors.push('Type is required and must be a string')
  }

  // Length limits
  if (typeof body.title === 'string' && body.title.length > 200) {
    errors.push('Title must be 200 characters or less')
  }
  if (typeof body.description === 'string' && body.description.length > 5000) {
    errors.push('Description must be 5000 characters or less')
  }

  // Type validation
  const validTypes = ['Bug Report', 'Feature Request', 'Improvement', 'Question', 'Other']
  if (typeof body.type === 'string' && !validTypes.includes(body.type)) {
    errors.push('Invalid feedback type')
  }

  // Email validation (if provided)
  if (body.email !== undefined && body.email !== '') {
    if (
      typeof body.email !== 'string' ||
      body.email.length > 254 ||
      !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(body.email)
    ) {
      errors.push('Invalid email format')
    }
  }

  if (body.attachments !== undefined) {
    if (!Array.isArray(body.attachments)) {
      errors.push('Attachments must be an array')
    } else {
      if (body.attachments.length > MAX_FEEDBACK_ATTACHMENTS) {
        errors.push('Attachments must include 10 files or fewer')
        return { valid: false, errors }
      }
      if (body.attachments.length && body.type !== 'Bug Report')
        errors.push('Only bug reports accept attachments')

      for (const attachment of body.attachments) {
        if (!attachment || typeof attachment !== 'object') {
          errors.push('Each attachment must include valid metadata')
          continue
        }

        if (
          typeof attachment.filename !== 'string' ||
          !attachment.filename.trim() ||
          attachment.filename.length > 120
        ) {
          errors.push('Each attachment must include a filename')
        }
        if (typeof attachment.url !== 'string' || !attachmentPath(attachment.url)) {
          errors.push('Each attachment must include a valid URL')
        }
        if (
          typeof attachment.contentType !== 'string' ||
          !ALLOWED_FEEDBACK_ATTACHMENT_TYPES.has(attachment.contentType)
        ) {
          errors.push('Each attachment must use an allowed file type')
        }
        if (
          typeof attachment.size !== 'number' ||
          !Number.isSafeInteger(attachment.size) ||
          attachment.size <= 0
        ) {
          errors.push('Each attachment must include a valid size')
        } else if (attachment.size > MAX_FEEDBACK_ATTACHMENT_BYTES) {
          errors.push('Each attachment must be 10 MB or less')
        }
      }
    }
  }

  return { valid: errors.length === 0, errors }
}

// Sanitize function
export const sanitizeInput = (input: string): string => {
  return input
    .replace(/[<>]/g, '') // Remove HTML brackets
    .trim()
    .slice(0, 5000) // Hard limit
}

export const validateGitHubToken = (token: string): boolean => {
  // GitHub tokens start with specific prefixes
  const validPrefixes = ['ghp_', 'github_pat_']
  return validPrefixes.some((prefix) => token.startsWith(prefix)) && token.length >= 40
}
