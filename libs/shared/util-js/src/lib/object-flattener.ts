// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function objectFlattener(ob: any): { [key: string]: unknown } {
  const toReturn: { [key: string]: unknown } = {}

  for (const i in ob) {
    if (!Object.prototype.hasOwnProperty.call(ob, i)) continue

    if (typeof ob[i] == 'object' && ob[i] !== null && Object.keys(ob[i]).length > 0) {
      const flatObject = objectFlattener(ob[i])
      for (const x in flatObject) {
        if (!Object.prototype.hasOwnProperty.call(flatObject, x)) continue

        toReturn[i + '.' + x] = flatObject[x]
      }
    } else {
      toReturn[i] = ob[i]
    }
  }
  return toReturn
}
