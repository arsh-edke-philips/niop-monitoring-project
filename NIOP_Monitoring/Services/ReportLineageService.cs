using Dapper;
using NIOP_Monitoring.Models;
using System.Data;

namespace NIOP_Monitoring.Services
{
    public class ReportLineageService
    {
        private readonly IDbConnection _connection;

        public ReportLineageService(IDbConnection connection)
        {
            _connection = connection;
        }

        public async Task<LineagePage<ReportPathViewModel>> GetReportLineage(LineagePageRequest page, CancellationToken ct)
        {
            // const string query = @"
            //                     select r.Number as ReportNumber, rs.Name as ReportStatus, rt.Name as ReportType,
            //                     r.OnHold as OnHold, r.OnHoldBy as OnHoldBy, OnHoldReason as OnHoldReason,
            //                     a.Id as AttachmentId, at.Name as AttachmentType, ot.Name as ObjectType, a.ContentType as ContentType,
            //                     e.Number as EnrollmentNumber, es.Name as EnrollmentStatus, dt.Name as DeviceType, f.Name as Facility
            //                     from Report r
            //                     inner join ReportStatus rs
            //                     on rs.Id = r.ReportStatusId
            //                     inner join ReportType rt
            //                     on rt.Id = r.ReportTypeId
            //                     inner join Facility f
            //                     on f.Id = r.FacilityId
            //                     inner join Enrollment e
            //                     on e.Id = r.EnrollmentId
            //                     inner join EnrollmentStatus es
            //                     on es.Id = e.StatusId
            //                     inner join DeviceType dt
            //                     on e.DeviceTypeId = dt.Id
            //                     left join Attachment a
            //                     on a.Id = r.ReportFileId
            //                     left join AttachmentType at
            //                     on a.AttachmentTypeId = at.Id
            //                     left join ObjectType ot
            //                     on a.ObjectTypeId = ot.Id
            //                     where (@Exact = 1 and CONVERT(nvarchar(30), r.Number) = @Search)
            //                        or (@Exact = 0 and (@Search = '' or CHARINDEX(@Search, CONCAT(r.Number, ' ', rt.Name, N' · ', rs.Name) COLLATE Latin1_General_100_CI_AS) > 0))
            //                     order by r.Number, r.Id
            //                     offset @Offset rows fetch next @FetchSize rows only";

            const string query = @"SELECT
                                    r.Number       AS ReportNumber,
                                    rs.Name        AS ReportStatus,
                                    rt.Name        AS ReportType,
                                    r.CreatedDate  AS CreatedDate,
                                    r.OnHold,
                                    r.OnHoldBy,
                                    r.OnHoldReason,
                                    a.Id           AS AttachmentId,
                                    at.Name        AS AttachmentType,
                                    ot.Name        AS ObjectType,
                                    a.ContentType,
                                    e.Id           AS EnrollmentId,
                                    e.Number       AS EnrollmentNumber,
                                    es.Name        AS EnrollmentStatus,
                                    dt.Name        AS DeviceType,
                                    f.Name         AS Facility
                                FROM dbo.Report r
                                LEFT JOIN dbo.ReportStatus     rs ON rs.Id = r.ReportStatusId
                                LEFT JOIN dbo.ReportType       rt ON rt.Id = r.ReportTypeId
                                LEFT JOIN dbo.Facility         f  ON f.Id  = r.FacilityId
                                LEFT JOIN dbo.Enrollment       e  ON e.Id  = r.EnrollmentId
                                LEFT JOIN dbo.EnrollmentStatus es ON es.Id = e.StatusId
                                LEFT JOIN dbo.DeviceType       dt ON dt.Id = e.DeviceTypeId
                                LEFT JOIN dbo.Attachment       a  ON a.Id  = r.ReportFileId
                                LEFT JOIN dbo.AttachmentType   at ON at.Id = a.AttachmentTypeId
                                LEFT JOIN dbo.ObjectType       ot ON ot.Id = a.ObjectTypeId
                                WHERE (@Exact = 1 AND CONVERT(nvarchar(30), r.Number) = @Search)
                                   OR (@Exact = 0 AND (@Search = '' OR CHARINDEX(@Search, CONCAT(r.Number, ' ', rt.Name, N' · ', rs.Name) COLLATE Latin1_General_100_CI_AS) > 0))
                                ORDER BY r.Number, r.Id
                                OFFSET @Offset ROWS FETCH NEXT @FetchSize ROWS ONLY";

            var result = await _connection.QueryAsync<ReportPathViewModel>(new CommandDefinition(query, page, cancellationToken: ct));
            return LineagePage<ReportPathViewModel>.From(result);
        }
    }
}
