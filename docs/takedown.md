# Takedown Procedure

If a rights holder requests removal of **Altered Forge** (`dragoonant/altered-forge`), run the following commands to take down the GitHub Pages site and repository immediately:

```bash
# 1. Disable GitHub Pages
gh api -X DELETE repos/dragoonant/altered-forge/pages

# 2. Delete the gh-pages branch
git push origin --delete gh-pages

# 3. Make the repository private (or delete it completely)
gh repo edit dragoonant/altered-forge --visibility private --accept-visibility-change-consequences
# Or full deletion:
# gh repo delete dragoonant/altered-forge --yes
```
