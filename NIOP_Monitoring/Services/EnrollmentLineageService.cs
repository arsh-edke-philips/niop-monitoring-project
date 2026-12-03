using Dapper;
using NIOP_Monitoring.Models;
using System.Data;

namespace NIOP_Monitoring.Services
{
    public class EnrollmentLineageService
    {
        private readonly IDbConnection _connection;

        public EnrollmentLineageService(IDbConnection connection)
        {
            _connection = connection;
        }

        public async Task<LineagePage<EnrollmentPathViewModel>> GetEnrollmentLineage(LineagePageRequest page, CancellationToken ct)
        {
            // const string query = @"WITH page AS (
            //                     SELECT DISTINCT e.Number
            //                     FROM Enrollment e
            //                     INNER JOIN EnrollmentStatus es ON es.Id = e.StatusId
            //                     INNER JOIN DeviceType dt ON dt.Id = e.DeviceTypeId
            //                     INNER JOIN Facility f ON f.Id = e.FacilityId
            //                     INNER JOIN BillingMethod bm ON bm.Id = e.BillingMethodId
            //                     WHERE (@Exact = 1 AND CONVERT(nvarchar(30), e.Number) = @Search)
            //                        OR (@Exact = 0 AND (@Search = '' OR CHARINDEX(@Search, CONCAT(e.Number, ' ', es.Name, N' · ', f.Name) COLLATE Latin1_General_100_CI_AS) > 0))
            //                     ORDER BY e.Number
            //                     OFFSET @Offset ROWS FETCH NEXT @FetchSize ROWS ONLY
            //                     )
            //                     SELECT
            //                       e.Number AS EnrollmentNumber,
            //                       es.Name AS EnrollmentStatus,
            //                       dt.Name AS DeviceType,
            //                       f.Name as Facility,
            //                       bm.Name AS BillingMethod,
            //                       bs.Name AS BillingStatus,
            //                       (SELECT COUNT(*) FROM PendingAttachment pa WHERE pa.EnrollmentId = e.Id) AS PendingAttachmentCount,
            //                       o.Number AS OrderNumber,        
            //                       a.Id as AttachmentId,
            //                       a.ContentType AS ContentType,
            //                       at.Name AS AttachmentType,
            //                       r.Number AS ReportNumber,
            //                       rt.Name AS ReportType
            //                     FROM Enrollment e
            //                     INNER JOIN page p ON p.Number = e.Number
            //                     INNER JOIN EnrollmentStatus es ON es.Id = e.StatusId
            //                     INNER JOIN DeviceType dt ON dt.Id = e.DeviceTypeId
            //                     INNER JOIN Facility f on f.Id = e.FacilityId
            //                     INNER JOIN BillingMethod bm ON bm.Id = e.BillingMethodId
            //                     LEFT JOIN [Novus].[dbo].[Order] o on o.EnrollmentId = e.Id
            //                     LEFT JOIN BillingStatus bs ON bs.Id = e.BillingStatusId
            //                     LEFT JOIN Attachment a ON a.ObjectId = e.Id
            //                     LEFT JOIN AttachmentType at ON at.Id = a.AttachmentTypeId
            //                     LEFT JOIN Report r ON r.EnrollmentId = e.Id
            //                     LEFT JOIN ReportType rt ON rt.Id = r.ReportTypeId
            //                     ORDER BY e.Number";

            const string query = @"SELECT
                                    e.Id      AS EnrollmentId,
                                    e.Number  AS EnrollmentNumber,
                                    es.Name   AS EnrollmentStatus,
                                    dt.Name   AS DeviceType,
                                    f.Name    AS Facility,
                                    bm.Name   AS BillingMethod,
                                    bs.Name   AS BillingStatus,
                                    (SELECT COUNT(*) FROM dbo.PendingAttachment pa WHERE pa.EnrollmentId = e.Id) AS PendingAttachmentCount,
                                    ord.OrderNumbersJson,
                                    ord.OrderCount,
                                    att.AttachmentIdsJson,
                                    att.AttachmentCount,
                                    rep.ReportNumbersJson,
                                    rep.ReportTypesJson,
                                    rep.ReportCount
                                FROM dbo.Enrollment e
                                LEFT JOIN dbo.EnrollmentStatus es ON es.Id = e.StatusId
                                LEFT JOIN dbo.DeviceType       dt ON dt.Id = e.DeviceTypeId
                                LEFT JOIN dbo.Facility         f  ON f.Id  = e.FacilityId
                                LEFT JOIN dbo.BillingMethod    bm ON bm.Id = e.BillingMethodId
                                LEFT JOIN dbo.BillingStatus    bs ON bs.Id = e.BillingStatusId
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN o.Number IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(o.Number AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY o.Number), ']') AS OrderNumbersJson,
                                        COUNT(*) AS OrderCount
                                    FROM dbo.[Order] o
                                    WHERE o.EnrollmentId = e.Id
                                ) ord
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN a.Id IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(a.Id AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY a.Id), ']') AS AttachmentIdsJson,
                                        COUNT(*) AS AttachmentCount
                                    FROM dbo.Attachment a
                                    WHERE a.ObjectId = e.Id
                                ) att
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN r.Number IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(r.Number AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY r.Number), ']') AS ReportNumbersJson,
                                        CONCAT('[', STRING_AGG(CASE WHEN rt.Name IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(rt.Name AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY r.Number), ']') AS ReportTypesJson,
                                        COUNT(*) AS ReportCount
                                    FROM dbo.Report r
                                    INNER JOIN dbo.ReportType rt ON rt.Id = r.ReportTypeId
                                    WHERE r.EnrollmentId = e.Id
                                ) rep
                                WHERE (@Exact = 1 AND CONVERT(nvarchar(30), e.Number) = @Search)
                                   OR (@Exact = 0 AND (@Search = '' OR CHARINDEX(@Search, CONCAT(e.Number, ' ', es.Name, N' · ', f.Name) COLLATE Latin1_General_100_CI_AS) > 0))
                                ORDER BY e.Number, e.Id
                                OFFSET @Offset ROWS FETCH NEXT @FetchSize ROWS ONLY";

            var result = await _connection.QueryAsync<EnrollmentPathViewModel>(new CommandDefinition(query, page, cancellationToken: ct));
            return LineagePage<EnrollmentPathViewModel>.From(result);
        }
    }
}
