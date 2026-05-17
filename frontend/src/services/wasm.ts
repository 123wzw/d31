let wasmModule: any = null;
let sharedBuffer: Uint8Array | null = null;

export const loadWasmModule = async (): Promise<any> => {
  if (wasmModule) {
    return wasmModule;
  }

  try {
    const wasm = await import('/wasm/wasm_filters.js');
    await wasm.default();
    wasmModule = wasm;
    console.log('Wasm module loaded successfully');
    return wasmModule;
  } catch (error) {
    console.error('Failed to load Wasm module:', error);
    throw error;
  }
};

const ensureBufferSize = (size: number): Uint8Array => {
  if (!sharedBuffer || sharedBuffer.length < size) {
    sharedBuffer = new Uint8Array(size);
  }
  return sharedBuffer;
};

export const applyFilter = (
  wasm: any,
  imageData: ImageData,
  filterName: string
): ImageData => {
  const { data, width, height } = imageData;
  const size = data.length;
  
  const mutableData = ensureBufferSize(size);
  mutableData.set(data);

  switch (filterName) {
    case 'grayscale':
      wasm.grayscale(mutableData, width, height);
      break;
    case 'invert':
      wasm.invert(mutableData, width, height);
      break;
    case 'edge_detection':
      wasm.edge_detection(mutableData, width, height);
      break;
    case 'sepia':
      wasm.sepia(mutableData, width, height);
      break;
    case 'blur':
      wasm.blur(mutableData, width, height);
      break;
    case 'none':
    default:
      return imageData;
  }

  const resultData = new Uint8ClampedArray(mutableData.buffer, 0, size);
  return new ImageData(resultData, width, height);
};

export const releaseWasmResources = (wasm: any) => {
  if (wasm && wasm.free_temp_buffer) {
    wasm.free_temp_buffer();
  }
  sharedBuffer = null;
};
