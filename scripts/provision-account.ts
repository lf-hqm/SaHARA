#!/usr/bin/env node
import 'dotenv/config';
import readline from 'node:readline';
import { checkDatabaseHealth } from '../src/server/db.ts';
import {
  ProvisioningError,
  provisionEmployerAccount,
  provisionInitialAdmin,
} from '../src/server/provision.ts';

function parseArgs(argv: string[]): {
  role: 'cedec_admin' | 'employer' | null;
  allowAdditionalAdmin: boolean;
} {
  let role: 'cedec_admin' | 'employer' | null = null;
  let allowAdditionalAdmin = false;

  for (const arg of argv) {
    if (arg === '--password' || arg.startsWith('--password=') || arg === '-p') {
      throw new ProvisioningError(
        'Do not pass passwords via command-line arguments. Use the interactive prompt or private PROVISION_PASSWORD environment variable.'
      );
    }
    if (arg.startsWith('--role=')) {
      const value = arg.slice('--role='.length).trim();
      if (value === 'cedec_admin' || value === 'employer') {
        role = value;
      } else {
        throw new ProvisioningError(
          'Unsupported role. Allowed values: --role=cedec_admin or --role=employer'
        );
      }
    } else if (arg === '--allow-additional-admin') {
      allowAdditionalAdmin = true;
    }
  }

  return { role, allowAdditionalAdmin };
}

function promptLine(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptSecret(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    return promptLine(question);
  }
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let secret = '';
    const onData = (ch: string) => {
      if (ch === '\u0003') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        stdout.write('\n');
        reject(new ProvisioningError('Provisioning cancelled by operator.'));
        return;
      }
      if (ch === '\r' || ch === '\n') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        stdout.write('\n');
        resolve(secret);
        return;
      }
      if (ch === '\u007f' || ch === '\b') {
        if (secret.length > 0) {
          secret = secret.slice(0, -1);
          stdout.write('\b \b');
        }
        return;
      }
      secret += ch;
      stdout.write('*');
    };
    stdin.on('data', onData);
  });
}

async function resolveInput(envKey: string, label: string, isSecret = false): Promise<string> {
  const fromEnv = (process.env[envKey] || '').trim();
  if (fromEnv) return fromEnv;
  if (!process.stdin.isTTY) {
    throw new ProvisioningError(
      `Missing required environment variable ${envKey} in non-interactive mode.`
    );
  }
  return isSecret ? await promptSecret(`${label}: `) : await promptLine(`${label}: `);
}

async function main(): Promise<void> {
  const { role, allowAdditionalAdmin } = parseArgs(process.argv.slice(2));
  if (!role) {
    console.error(
      'Usage:\n' +
        '  npm run provision:admin [-- --allow-additional-admin]\n' +
        '  npm run provision:employer\n'
    );
    process.exit(1);
  }

  const health = await checkDatabaseHealth();
  if (health.database_status !== 'supabase_connected' || !health.schema_ready) {
    throw new ProvisioningError(
      `Supabase database is not ready (status: ${health.database_status}). ${health.error || 'Ensure SUPABASE_URL, SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY), and database/schema.sql are configured.'}`
    );
  }

  const email = await resolveInput('PROVISION_EMAIL', 'Account email');
  const fullName = await resolveInput('PROVISION_FULL_NAME', 'Full name');
  const password = await resolveInput(
    'PROVISION_PASSWORD',
    'Strong password (min 8 chars, letters + numbers)',
    true
  );

  if (role === 'cedec_admin') {
    const result = await provisionInitialAdmin({
      email,
      full_name: fullName,
      password,
      allowAdditionalAdmin,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          message: 'Career Centre administrator provisioned successfully.',
          account: result,
        },
        null,
        2
      )
    );
    return;
  }

  const existingCompanyId = (process.env.PROVISION_COMPANY_ID || '').trim();
  let companyId = existingCompanyId;
  if (!companyId && process.stdin.isTTY && !process.env.PROVISION_COMPANY_NAME) {
    companyId = await promptLine(
      'Existing company_id (press Enter to register a new pending company instead): '
    );
  }

  if (companyId) {
    const result = await provisionEmployerAccount({
      email,
      full_name: fullName,
      password,
      company_id: companyId,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          message: 'Employer account linked to existing company successfully.',
          result,
        },
        null,
        2
      )
    );
    return;
  }

  const companyName = await resolveInput('PROVISION_COMPANY_NAME', 'Company name');
  const industrySector = await resolveInput('PROVISION_COMPANY_SECTOR', 'Industry sector');
  const location = await resolveInput('PROVISION_COMPANY_LOCATION', 'Company location');
  const contactPerson = await resolveInput(
    'PROVISION_COMPANY_CONTACT_PERSON',
    'Company contact person'
  );
  const contactEmail = await resolveInput(
    'PROVISION_COMPANY_CONTACT_EMAIL',
    'Company contact email'
  );
  const contactPhone = (process.env.PROVISION_COMPANY_CONTACT_PHONE || '').trim();

  const result = await provisionEmployerAccount({
    email,
    full_name: fullName,
    password,
    new_company: {
      name: companyName,
      industry_sector: industrySector,
      location,
      contact_person: contactPerson,
      contact_email: contactEmail,
      contact_phone: contactPhone,
    },
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        message:
          'Employer account provisioned with pending company verification status. A Career Centre officer must verify the company and record an LOI reference before referrals can be sent.',
        result,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : 'Provisioning failed.';
  console.error(`[SaHARA Provisioning Error] ${msg}`);
  process.exit(1);
});
