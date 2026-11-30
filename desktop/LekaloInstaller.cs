using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Установка ЛЕКАЛО")]
[assembly: AssemblyProduct("ЛЕКАЛО — Pattern Studio")]
[assembly: AssemblyCompany("LEKALO Open Source")]

namespace Lekalo.WindowsInstaller
{
    internal static class Program
    {
        private const string Title = "ЛЕКАЛО — Pattern Studio";
        private const string DesktopMutex = @"Local\Lekalo.PatternStudio.Desktop.1";

        [STAThread]
        private static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try
            {
                var location = InstallLocation.ForCurrentUser();
#if UNINSTALLER
                if (args.Length == 0)
                    return BeginUninstall(location);
                int parentId;
                if (args.Length != 2 || args[0] != "--remove-worker" || !int.TryParse(args[1], out parentId))
                    return 64;
                WaitForUninstallerToExit(parentId);
                RunWithoutOpenApp(delegate
                {
                    Installer.Remove(location);
                    WindowsIntegration.Unregister(location);
                });
                MessageBox.Show("ЛЕКАЛО удалено. Локальные выкройки и настройки сохранены.", Title,
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
#else
                if (args.Length != 0)
                    return 64;
                string text = "Установить ЛЕКАЛО " + Installer.Version + " для текущего пользователя?\r\n\r\n" +
                    "Программа добавит ярлыки на рабочий стол и в меню «Пуск». При обновлении локальные выкройки и настройки сохраняются.";
                if (MessageBox.Show(text, Title, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK)
                    return 0;
                RunWithoutOpenApp(delegate
                {
                    Installer.Install(location);
                    WindowsIntegration.Register(location);
                });
                if (MessageBox.Show("Готово. Открыть ЛЕКАЛО?", Title, MessageBoxButtons.YesNo,
                    MessageBoxIcon.Information) == DialogResult.Yes)
                    Process.Start(new ProcessStartInfo(location.AppExe) { WorkingDirectory = location.Directory });
#endif
                return 0;
            }
            catch (Exception exception)
            {
                MessageBox.Show(exception.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }

        private static void RunWithoutOpenApp(Action operation)
        {
            bool created;
            using (var mutex = new Mutex(true, DesktopMutex, out created))
            {
                if (!created)
                    throw new InvalidOperationException("Закройте ЛЕКАЛО и затем повторите операцию.");
                try
                {
                    operation();
                }
                finally
                {
                    mutex.ReleaseMutex();
                }
            }
        }

#if UNINSTALLER
        private static int BeginUninstall(InstallLocation location)
        {
            if (!Installer.SamePath(Application.ExecutablePath, location.Uninstaller))
                throw new InvalidOperationException("Запускайте удаление из списка установленных приложений Windows.");
            if (MessageBox.Show("Удалить программу ЛЕКАЛО с этого компьютера? " +
                "Ваши локальные выкройки и настройки сохранятся.", Title, MessageBoxButtons.YesNo,
                MessageBoxIcon.Question) != DialogResult.Yes)
                return 0;

            // The installed executable must exit before its files can be removed.
            string helper = Path.Combine(Path.GetTempPath(), "LEKALO-uninstall-" + Guid.NewGuid().ToString("N") + ".exe");
            File.Copy(location.Uninstaller, helper);
            using (Process current = Process.GetCurrentProcess())
                Process.Start(new ProcessStartInfo(helper, "--remove-worker " + current.Id) { UseShellExecute = false });
            return 0;
        }

        private static void WaitForUninstallerToExit(int processId)
        {
            bool ownTempCopy = Installer.SamePath(Path.GetDirectoryName(Application.ExecutablePath), Path.GetTempPath())
                && Path.GetFileName(Application.ExecutablePath).StartsWith("LEKALO-uninstall-", StringComparison.OrdinalIgnoreCase);
            if (!ownTempCopy)
                throw new InvalidOperationException("Некорректный запуск удаления ЛЕКАЛО.");
            try
            {
                using (Process original = Process.GetProcessById(processId))
                    if (!original.WaitForExit(10000))
                        throw new IOException("Окно удаления ещё открыто. Закройте его и повторите.");
            }
            catch (ArgumentException)
            {
                // The original already exited.
            }
        }
#endif
    }

    internal sealed class InstallLocation
    {
        internal readonly string Directory;
        internal readonly string DesktopLink;
        internal readonly string MenuLink;
        internal readonly string RegistryPath;

        internal InstallLocation(string directory, string desktopLink, string menuLink, string registryPath)
        {
            Directory = Path.GetFullPath(directory);
            DesktopLink = desktopLink;
            MenuLink = menuLink;
            RegistryPath = registryPath;
        }

        internal string AppExe { get { return Path.Combine(Directory, "LEKALO.exe"); } }
        internal string Uninstaller { get { return Path.Combine(Directory, "Uninstall.exe"); } }

        internal static InstallLocation ForCurrentUser()
        {
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (String.IsNullOrEmpty(local))
                throw new InvalidOperationException("Windows не нашла папку текущего пользователя.");
            return new InstallLocation(
                Path.Combine(local, "Programs", "LEKALO"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "ЛЕКАЛО.lnk"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "ЛЕКАЛО.lnk"),
                @"Software\Microsoft\Windows\CurrentVersion\Uninstall\LEKALO.PatternStudio");
        }
    }

    internal static class Installer
    {
        private const string Receipt = "LEKALO.installed";
        private const string ReceiptHeader = "LEKALO PATTERN STUDIO PACKAGE 1";
        internal static string Version
        {
            get
            {
                return ((AssemblyInformationalVersionAttribute)Attribute.GetCustomAttribute(
                    Assembly.GetExecutingAssembly(), typeof(AssemblyInformationalVersionAttribute))).InformationalVersion;
            }
        }

        internal static bool SamePath(string a, string b)
        {
            return !String.IsNullOrEmpty(a) && !String.IsNullOrEmpty(b) &&
                String.Equals(Path.GetFullPath(a).TrimEnd('\\'), Path.GetFullPath(b).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);
        }

        internal static void Install(InstallLocation location)
        {
            EnsureNoReparsePointsInPath(location.Directory);
            bool updating = Directory.Exists(location.Directory);
            if (updating)
                ReadAndCheckReceipt(location.Directory);

            string stage = location.Directory + ".staging-" + Guid.NewGuid().ToString("N");
            string backup = location.Directory + ".previous-" + Guid.NewGuid().ToString("N");
            Directory.CreateDirectory(stage);
            try
            {
                ExtractPackage(stage);
                if (updating)
                    Directory.Move(location.Directory, backup);
                try
                {
                    Directory.Move(stage, location.Directory);
                }
                catch
                {
                    if (updating)
                        Directory.Move(backup, location.Directory);
                    throw;
                }
                if (updating)
                    DeletePackage(backup);
            }
            finally
            {
                if (Directory.Exists(stage))
                    DeletePackage(stage);
            }
        }

        internal static void Remove(InstallLocation location)
        {
            EnsureNoReparsePointsInPath(location.Directory);
            if (!Directory.Exists(location.Directory))
                return;
            ReadAndCheckReceipt(location.Directory);
            string staging = location.Directory + ".removed-" + Guid.NewGuid().ToString("N");
            Directory.Move(location.Directory, staging);
            DeletePackage(staging);
        }

        private static void ExtractPackage(string stage)
        {
            string prefix = "LEKALO-Pattern-Studio-" + Version + "-win-x64/";
            var files = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            using (Stream content = GetResource("LEKALO.Portable.zip"))
            using (var zip = new ZipArchive(content, ZipArchiveMode.Read))
            {
                foreach (ZipArchiveEntry entry in zip.Entries)
                {
                    string name = entry.FullName.Replace('\\', '/');
                    if (!name.StartsWith(prefix, StringComparison.Ordinal))
                        throw new InvalidDataException("Пакет установки повреждён или имеет другую версию.");
                    if (name.EndsWith("/", StringComparison.Ordinal))
                        continue;
                    string relative = name.Substring(prefix.Length);
                    if (relative.Equals(Receipt, StringComparison.OrdinalIgnoreCase) ||
                        relative.Equals("Uninstall.exe", StringComparison.OrdinalIgnoreCase) || !files.Add(relative))
                        throw new InvalidDataException("Пакет установки содержит повторяющиеся или зарезервированные файлы.");
                    string full = Inside(stage, relative);
                    Directory.CreateDirectory(Path.GetDirectoryName(full));
                    using (var output = new FileStream(full, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    using (Stream input = entry.Open())
                        input.CopyTo(output);
                }
            }
            string exe = Path.Combine(stage, "LEKALO.exe");
            if (!File.Exists(exe) || !File.Exists(Path.Combine(stage, "app", "index.html")) ||
                FileVersionInfo.GetVersionInfo(exe).ProductVersion != Version)
                throw new InvalidDataException("В пакете установки отсутствуют файлы ЛЕКАЛО " + Version + ".");
            using (Stream input = GetResource("LEKALO.Uninstall.exe"))
            using (var output = new FileStream(Path.Combine(stage, "Uninstall.exe"), FileMode.CreateNew, FileAccess.Write))
                input.CopyTo(output);
            files.Add("Uninstall.exe");
            File.WriteAllLines(Path.Combine(stage, Receipt), new[] { ReceiptHeader }.Concat(files.OrderBy(name => name, StringComparer.Ordinal)));
        }

        private static Stream GetResource(string name)
        {
            Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
            if (stream == null)
                throw new InvalidDataException("Пакет установки повреждён.");
            return stream;
        }

        private static string Inside(string root, string relative)
        {
            if (Path.IsPathRooted(relative) || relative.Split('/').Any(part =>
                part.Length == 0 || part == "." || part == ".." || part.EndsWith(".", StringComparison.Ordinal) ||
                part.EndsWith(" ", StringComparison.Ordinal) || part.IndexOf('\\') >= 0 ||
                part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0))
                throw new InvalidDataException("Пакет установки содержит недопустимое имя файла.");
            string prefix = Path.GetFullPath(root).TrimEnd('\\') + "\\";
            string full = Path.GetFullPath(Path.Combine(root, relative.Replace('/', '\\')));
            if (!full.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Недопустимый путь установки ЛЕКАЛО.");
            return full;
        }

        private static void ReadAndCheckReceipt(string directory)
        {
            string receipt = Path.Combine(directory, Receipt);
            if (!File.Exists(receipt))
                throw new IOException("Папка «" + directory + "» содержит файлы вне установки ЛЕКАЛО. Переместите её перед повторной попыткой.");
            if ((File.GetAttributes(receipt) & FileAttributes.ReparsePoint) != 0 || new FileInfo(receipt).Length > 262144)
                throw new IOException("Повреждён список установленных файлов ЛЕКАЛО.");
            string[] contents = File.ReadAllLines(receipt);
            if (contents.Length < 4 || contents[0] != ReceiptHeader)
                throw new IOException("Повреждён список установленных файлов ЛЕКАЛО.");
            var expected = new HashSet<string>(contents.Skip(1).Select(name => Inside(directory, name)),
                StringComparer.OrdinalIgnoreCase);
            expected.Add(receipt);
            foreach (string file in Inventory(directory).Where(path => !Directory.Exists(path)))
                if (!expected.Contains(file))
                    throw new IOException("В папке программы есть дополнительные файлы. Переместите файл «" +
                        file + "» и повторите операцию.");
        }

        private static void EnsureNoReparsePointsInPath(string path)
        {
            for (var directory = new DirectoryInfo(path); directory != null; directory = directory.Parent)
            {
                // GetAttributes detects a broken junction as well as an existing one.
                FileAttributes attributes;
                try { attributes = File.GetAttributes(directory.FullName); }
                catch (FileNotFoundException) { continue; }
                catch (DirectoryNotFoundException) { continue; }
                if ((attributes & FileAttributes.ReparsePoint) != 0)
                    throw new IOException("ЛЕКАЛО не изменяет папку программы через символические ссылки.");
            }
        }

        private static IEnumerable<string> Inventory(string root)
        {
            foreach (string path in Directory.EnumerateFileSystemEntries(root))
            {
                var attributes = File.GetAttributes(path);
                if ((attributes & FileAttributes.ReparsePoint) != 0)
                    throw new IOException("Символическая ссылка обнаружена внутри папки установки ЛЕКАЛО.");
                if ((attributes & FileAttributes.Directory) != 0)
                    foreach (string child in Inventory(path))
                        yield return child;
                yield return path;
            }
        }

        private static void DeletePackage(string path)
        {
            // Take a complete, validated inventory before deleting any file.
            EnsureNoReparsePointsInPath(path);
            string[] entries = Inventory(path).ToArray();
            foreach (string entry in entries)
                if (Directory.Exists(entry))
                    Directory.Delete(entry);
                else
                    File.Delete(entry);
            Directory.Delete(path);
        }
    }

    internal static class WindowsIntegration
    {
        internal static void Register(InstallLocation location)
        {
            using (RegistryKey key = Registry.CurrentUser.CreateSubKey(location.RegistryPath))
            {
                key.SetValue("DisplayName", "ЛЕКАЛО — Pattern Studio");
                key.SetValue("DisplayVersion", Installer.Version);
                key.SetValue("Publisher", "LEKALO Open Source");
                key.SetValue("DisplayIcon", location.AppExe + ",0");
                key.SetValue("InstallLocation", location.Directory);
                key.SetValue("UninstallString", "\"" + location.Uninstaller + "\"");
                key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
            UpdateShortcut(location.DesktopLink, location.AppExe, true);
            UpdateShortcut(location.MenuLink, location.AppExe, true);
        }

        internal static void Unregister(InstallLocation location)
        {
            UpdateShortcut(location.DesktopLink, location.AppExe, false);
            UpdateShortcut(location.MenuLink, location.AppExe, false);
            Registry.CurrentUser.DeleteSubKeyTree(location.RegistryPath, false);
        }

        private static void UpdateShortcut(string path, string target, bool create)
        {
            if (!create && !File.Exists(path))
                return;
            if (!Path.IsPathRooted(path) || !Directory.Exists(Path.GetDirectoryName(path)))
                return;
            bool existing = File.Exists(path);
            object shellObject = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            object shortcutObject = null;
            try
            {
                dynamic shell = shellObject;
                shortcutObject = shell.CreateShortcut(path);
                dynamic shortcut = shortcutObject;
                if (existing && !Installer.SamePath((string)shortcut.TargetPath, target))
                    return; // A user shortcut with the same name belongs to them.
                if (!create)
                    File.Delete(path);
                else
                {
                    shortcut.TargetPath = target;
                    shortcut.Arguments = "";
                    shortcut.WorkingDirectory = Path.GetDirectoryName(target);
                    shortcut.IconLocation = target + ",0";
                    shortcut.Description = "ЛЕКАЛО — выкройки по меркам";
                    shortcut.Save();
                }
            }
            finally
            {
                if (shortcutObject != null)
                    Marshal.FinalReleaseComObject(shortcutObject);
                Marshal.FinalReleaseComObject(shellObject);
            }
        }
    }
}
