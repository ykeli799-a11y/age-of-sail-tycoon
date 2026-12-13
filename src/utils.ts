export const asInferredKeysWithValue =
  <ValueType>() =>
  <InferredKey>(value: { [key in keyof InferredKey]: ValueType }) => value;
