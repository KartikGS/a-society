import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { parseRoleIdentity } from '../../shared/role-id.js';
import { getWorkspaceRoot } from '../common/workspace.js';

export interface RoleContextEntry {
  requiredReadingVariables: string[];
}

/**
 * Builds the RoleContextEntry for a role instance from
 * a-docs/roles/<base-role-id>/required-readings.yaml:
 * required_readings: [ $VAR_NAME, ... ]
 */
export function buildRoleContext(
  projectNamespace: string,
  roleInstanceId: string
): RoleContextEntry | null {
  const baseRoleId = parseRoleIdentity(roleInstanceId).baseRoleId;
  const yamlPath = path.join(
    getWorkspaceRoot(),
    projectNamespace,
    'a-docs',
    'roles',
    baseRoleId,
    'required-readings.yaml'
  );

  if (!fs.existsSync(yamlPath)) {
    throw new Error(`required-readings.yaml not found at ${yamlPath} — cannot initialize session.`);
  }

  let config: any;
  try {
    config = yaml.load(fs.readFileSync(yamlPath, 'utf8'));
  } catch (error: any) {
    throw new Error(`Error parsing required-readings.yaml: ${error.message}`);
  }

  if (!config || typeof config !== 'object' || !Array.isArray(config.required_readings)) {
    throw new Error(`Invalid required-readings.yaml format at ${yamlPath}: expected a required_readings list`);
  }

  const readings = config.required_readings.filter((value: unknown): value is string => typeof value === 'string');
  return { requiredReadingVariables: Array.from(new Set<string>(readings)) };
}
