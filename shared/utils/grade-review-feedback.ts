type GradeReviewChoice = 'certified' | 'returned'

type GradeReviewFeedback = {
  remove: boolean
  toast: { title: string, color: 'success' | 'error' }
}

export async function resolveGradeReview(
  decision: GradeReviewChoice,
  submit: () => Promise<unknown>
): Promise<GradeReviewFeedback> {
  try {
    await submit()
    return {
      remove: true,
      toast: {
        color: 'success',
        title: decision === 'returned' ? 'Nota devuelta para corregir.' : 'Nota certificada.'
      }
    }
  } catch (cause) {
    const error = cause as { statusCode?: number, status?: number } | null | undefined
    const unavailable = (error?.statusCode ?? error?.status) === 404
    return {
      remove: unavailable,
      toast: {
        color: 'error',
        title: unavailable
          ? 'La solicitud ya no está disponible para revisión.'
          : 'No se pudo guardar la decisión. Intenta nuevamente.'
      }
    }
  }
}
