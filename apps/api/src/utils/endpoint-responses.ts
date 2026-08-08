/**
 * The handful of error responses every custom endpoint returns.
 *
 * Written out once because the *wording* is part of the contract, not just the
 * status: an anonymous caller and an authenticated non-member both get
 * `403 You are not allowed to perform this action.` on purpose, so the response
 * never reveals whether the document exists. That guarantee is only as good as
 * its consistency, and it was previously re-typed in five handlers.
 */

export const forbidden = (): Response =>
  Response.json(
    { errors: [{ message: 'You are not allowed to perform this action.' }] },
    { status: 403 },
  )

/** Used for "not yours" as well as "not there" — see the note above. */
export const notFound = (): Response =>
  Response.json({ errors: [{ message: 'Not found' }] }, { status: 404 })

export const badRequest = (message: string): Response =>
  Response.json({ errors: [{ message }] }, { status: 400 })
