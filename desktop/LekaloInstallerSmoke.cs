using System;
using System.Diagnostics;
using System.IO;
using Microsoft.Win32;

namespace Lekalo.WindowsInstaller
{
    internal static class InstallerSmoke
    {
        [STAThread]
        private static int Main()
        {
            string root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Smoke");
            string links = Path.Combine(root, "Shortcuts");
            Directory.CreateDirectory(links);
            var location = new InstallLocation(Path.Combine(root, "Programs", "LEKALO"),
                Path.Combine(links, "Desktop.lnk"), Path.Combine(links, "StartMenu.lnk"),
                @"Software\LEKALO.InstallerSmoke." + Guid.NewGuid().ToString("N"));
            string profileDirectory = Path.Combine(root, "Lekalo", "WebView2");
            Directory.CreateDirectory(profileDirectory);
            string profile = Path.Combine(profileDirectory, "Settings.json");
            File.WriteAllText(profile, "test profile");
            int result = 0;
            string message = "Installer smoke: install, update, uninstall, registry, shortcuts, and profile preservation passed.";
            try
            {
                Installer.Install(location);
                WindowsIntegration.Register(location);
                CheckInstall(location);

                string installedHome = Path.Combine(location.Directory, "app", "index.html");
                string expectedHome = File.ReadAllText(installedHome);
                File.WriteAllText(installedHome, "previous copy");
                Installer.Install(location);
                WindowsIntegration.Register(location);
                CheckInstall(location);
                Check(File.ReadAllText(installedHome) == expectedHome, "Update left the previous app files");

                string custom = Path.Combine(location.Directory, "my-pattern.svg");
                File.WriteAllText(custom, "pattern");
                ExpectBlocked(delegate { Installer.Install(location); });
                ExpectBlocked(delegate { Installer.Remove(location); });
                Check(File.ReadAllText(custom) == "pattern", "Unexpected user file was altered");
                File.Delete(custom);

                Installer.Remove(location);
                WindowsIntegration.Unregister(location);
                Check(!Directory.Exists(location.Directory), "Installed files were not removed");
                Check(!File.Exists(location.DesktopLink) && !File.Exists(location.MenuLink), "Shortcuts were not removed");
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(location.RegistryPath))
                    Check(key == null, "Registry entry was not removed");
                Check(File.ReadAllText(profile) == "test profile", "User profile was altered");
            }
            catch (Exception exception)
            {
                result = 1;
                message = exception.ToString();
            }
            finally
            {
                Registry.CurrentUser.DeleteSubKeyTree(location.RegistryPath, false);
                File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "InstallerSmoke.log"), message);
            }
            return result;
        }

        private static void CheckInstall(InstallLocation location)
        {
            Check(File.Exists(location.AppExe), "LEKALO.exe was not installed");
            Check(FileVersionInfo.GetVersionInfo(location.AppExe).ProductVersion == Installer.Version, "Installed EXE version mismatch");
            Check(FileVersionInfo.GetVersionInfo(location.Uninstaller).ProductVersion == Installer.Version, "Uninstaller version mismatch");
            Check(File.Exists(location.DesktopLink) && File.Exists(location.MenuLink), "Shortcuts were not created");
            using (RegistryKey key = Registry.CurrentUser.OpenSubKey(location.RegistryPath))
            {
                Check(key != null, "No registry entry");
                Check((string)key.GetValue("DisplayVersion") == Installer.Version, "Registry version mismatch");
                Check((string)key.GetValue("UninstallString") == "\"" + location.Uninstaller + "\"", "Wrong uninstall command");
            }
        }

        private static void ExpectBlocked(Action operation)
        {
            try
            {
                operation();
            }
            catch (IOException)
            {
                return;
            }
            throw new InvalidOperationException("The installer accepted a directory with a user file.");
        }

        private static void Check(bool condition, string message)
        {
            if (!condition)
                throw new InvalidOperationException(message);
        }
    }
}
