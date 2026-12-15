import jobs from '../dist-server/jobs.mjs';
export default function alerts(req,res) {
  req.url='/api/jobs?workspace=cron';
  return jobs(req,res);
}
