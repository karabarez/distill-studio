# Governance

DistillStudio is a small project with one maintainer: [@rehansheikh](https://github.com/rehansheikh), who makes the final decision on features, releases, and merges.

## How decisions are made

- **Everyday changes** are decided in the pull request.
- **Bigger changes** (new features, new dependencies, or anything that breaks existing projects) start as an issue, so people can comment before work begins.
- If a proposal is declined, the maintainer explains why.

## Rules for `main`

- Every change goes through a pull request, including the maintainer's own.
- The `verify`, `e2e`, and `title` checks must pass.
- Contributions need the maintainer's approval.

## Releases

Versions follow [Semantic Versioning](https://semver.org). A release pull request collects the changes since the last version, and the maintainer publishes them by merging it. Before 1.0, a breaking change raises the middle number, such as 0.1 to 0.2.

## Becoming a maintainer

Regular contributors who have had several good pull requests merged, and who review or help others kindly, may be invited. A new maintainer starts with permission to sort issues, and gets write access later.

If the project grows to several maintainers, this page will change to describe how they decide together.
