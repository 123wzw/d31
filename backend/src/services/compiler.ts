import { exec } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { promisify } from 'util';

const execAsync = promisify(exec);

const TEMP_DIR = path.join(os.tmpdir(), 'filter-compiler');
const STORAGE_DIR = path.join(__dirname, '../../storage');

const FILTER_TEMPLATE = `
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn apply_filter(data: &mut [u8], width: u32, height: u32) {
    {{USER_CODE}}
}
`;

const CARGO_TEMPLATE = `
[package]
name = "{{FILTER_NAME}}"
version = "0.1.0"
edition = "2021"

[lib]
crate-type = ["cdylib"]

[dependencies]
wasm-bindgen = "0.2"
web-sys = { version = "0.3", features = ["ImageData"] }
`;

async function ensureDirs() {
  await fs.mkdir(TEMP_DIR, { recursive: true });
  await fs.mkdir(STORAGE_DIR, { recursive: true });
  await fs.mkdir(path.join(STORAGE_DIR, 'code'), { recursive: true });
  await fs.mkdir(path.join(STORAGE_DIR, 'wasm'), { recursive: true });
}

async function cleanupTempDir(projectDir: string) {
  try {
    await fs.rm(projectDir, { recursive: true, force: true });
  } catch (e) {
    console.warn('Failed to cleanup temp dir:', e);
  }
}

function validateRustCode(code: string): { valid: boolean; error?: string } {
  const forbiddenPatterns = [
    /std::fs|std::env|std::process|std::thread|std::net/,
    /include!|include_str!|concat!|env!/,
    /unsafe\s*\{/,
    /file::|File::|OpenOptions::/,
    /Command::|std::process::/,
    /std::intrinsics::/,
    /asm!/,
    /global_asm!/,
    /link_section/,
    /no_mangle/,
    /extern\s*["']C["']/,
  ];

  for (const pattern of forbiddenPatterns) {
    if (pattern.test(code)) {
      return { valid: false, error: `Code contains forbidden pattern: ${pattern}` };
    }
  }

  if (code.length > 50000) {
    return { valid: false, error: 'Code too large (max 50KB)' };
  }

  return { valid: true };
}

export async function compileFilter(
  filterName: string,
  userCode: string
): Promise<{ success: boolean; wasmPath?: string; jsPath?: string; codePath?: string; error?: string }> {
  await ensureDirs();

  const validation = validateRustCode(userCode);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const projectId = `${filterName}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const projectDir = path.join(TEMP_DIR, projectId);
  const srcDir = path.join(projectDir, 'src');

  try {
    await fs.mkdir(srcDir, { recursive: true });

    const libRsContent = FILTER_TEMPLATE.replace('{{USER_CODE}}', userCode);
    await fs.writeFile(path.join(srcDir, 'lib.rs'), libRsContent);

    const cargoContent = CARGO_TEMPLATE.replace('{{FILTER_NAME}}', projectId.replace(/_/g, '-'));
    await fs.writeFile(path.join(projectDir, 'Cargo.toml'), cargoContent);

    await fs.copyFile(
      path.join(__dirname, '../../../wasm-filters/Cargo.lock'),
      path.join(projectDir, 'Cargo.lock')
    ).catch(() => {});

    try {
      await execAsync('wasm-pack build --target web --release', {
        cwd: projectDir,
        timeout: 120000,
        maxBuffer: 10 * 1024 * 1024,
        env: {
          ...process.env,
          RUSTFLAGS: '-C opt-level=3 -C debuginfo=0',
          CARGO_TARGET_DIR: path.join(projectDir, 'target'),
        },
      });
    } catch (compileError: any) {
      return { success: false, error: compileError.stdout + compileError.stderr };
    }

    const pkgDir = path.join(projectDir, 'pkg');
    const wasmFile = path.join(pkgDir, `${projectId.replace(/_/g, '-')}_bg.wasm`);
    const jsFile = path.join(pkgDir, `${projectId.replace(/_/g, '-')}.js`);

    const storageWasmPath = path.join(STORAGE_DIR, 'wasm', `${filterName}.wasm`);
    const storageJsPath = path.join(STORAGE_DIR, 'wasm', `${filterName}.js`);
    const storageCodePath = path.join(STORAGE_DIR, 'code', `${filterName}.rs`);

    try {
      await fs.copyFile(wasmFile, storageWasmPath);
      await fs.copyFile(jsFile, storageJsPath);
      await fs.writeFile(storageCodePath, userCode);
    } catch (copyError: any) {
      return { success: false, error: `Failed to copy files: ${copyError.message}` };
    }

    await cleanupTempDir(projectDir);

    return {
      success: true,
      wasmPath: `/storage/wasm/${filterName}.wasm`,
      jsPath: `/storage/wasm/${filterName}.js`,
      codePath: `/storage/code/${filterName}.rs`
    };
  } catch (error: any) {
    await cleanupTempDir(projectDir);
    return { success: false, error: error.message };
  }
}

export async function getFilterCode(fileName: string): Promise<string | null> {
  try {
    const filePath = path.join(STORAGE_DIR, 'code', fileName);
    return await fs.readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
}

export async function deleteFilterFiles(filterName: string): Promise<void> {
  const files = [
    path.join(STORAGE_DIR, 'wasm', `${filterName}.wasm`),
    path.join(STORAGE_DIR, 'wasm', `${filterName}.js`),
    path.join(STORAGE_DIR, 'code', `${filterName}.rs`),
  ];

  for (const file of files) {
    try {
      await fs.rm(file, { force: true });
    } catch (e) {
      console.warn(`Failed to delete ${file}:`, e);
    }
  }
}
