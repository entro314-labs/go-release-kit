# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.x.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

We take security vulnerabilities seriously. If you discover a security vulnerability in __PROJECT_NAME__, please follow these steps:

### 1. Do NOT Create a Public Issue

Please do not create a public GitHub issue for security vulnerabilities. This helps protect users until a fix is available.

### 2. Report Privately

Send your security report via email to:
- **Email**: [security@entro314-labs.com]
- **Subject**: `[SECURITY] __PROJECT_NAME__ Vulnerability Report`

### 3. Include Detailed Information

Please include the following information in your report:

- **Description**: A detailed description of the vulnerability
- **Impact**: What could an attacker accomplish by exploiting this vulnerability?
- **Reproduction**: Step-by-step instructions to reproduce the vulnerability
- **Environment**: Operating system, __PROJECT_NAME__ version, Go version
- **Supporting Material**: Screenshots, logs, or proof-of-concept code (if applicable)

### 4. Response Timeline

- **Acknowledgment**: We will acknowledge your report within 48 hours
- **Initial Assessment**: We will provide an initial assessment within 5 business days
- **Status Updates**: We will provide regular updates throughout the investigation
- **Resolution**: We aim to resolve critical vulnerabilities within 30 days

### 5. Coordinated Disclosure

1. We will work with you to understand and validate the vulnerability
2. We will develop and test a fix
3. We will coordinate the public disclosure timeline with you
4. We will credit you in our security advisory (if desired)

## Security Features

### Supply Chain Security
- All releases are signed with Cosign
- Published with SHA256 checksums for verification
- SBOM (Software Bill of Materials) attached to every release
- Dependencies monitored via `govulncheck` in CI

### Verification

The verification job downloads the published checksum file and its bundle.
It compares the file with the digest from the release job and requires the
exact workflow identity and GitHub OIDC issuer. For manual verification use
Cosign 3.1.6 or later and the workflow ref that ran the release. A manual
dispatch may run from a branch even when releasing a tag.

```bash
# Verify the keyless Cosign signature: the certificate names the workflow that signed
cosign verify-blob \
  --bundle checksums.txt.sigstore.json \
  --certificate-identity 'https://github.com/__ORG__/__PROJECT_NAME__/.github/workflows/release.yml@refs/tags/v1.2.3' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  checksums.txt

# Compare the downloaded files with the verified checksums
sha256sum -c checksums.txt
```

## Dependencies

We actively monitor dependencies for security vulnerabilities:
- Automated `govulncheck` scanning in CI
- Regular dependency updates
- Prompt response to vulnerability disclosures

## Contact

- **Security Team**: security@entro314-labs.com
- **GitHub Issues**: For non-security bugs and features only
